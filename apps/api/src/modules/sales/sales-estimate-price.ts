import type {AuthorizedIdentity,Tx} from '../identity/public.ts';
import {createHmac,timingSafeEqual} from 'node:crypto';
import {denied,invalid,requireActions,requireAdminKeys} from '../identity/public.ts';
import {estimatePricingLocation} from '../locations/public.ts';
import {customerSnapshot} from '../customers/public.ts';
import {prepareEstimatePriceLines} from '../products/public.ts';
import {quoteEstimateDiscount} from '../discounts/public.ts';
import {ApiFault} from '../../platform/http-fault.ts';
import {parseSaleQuote,SalesInputError} from './sales-quote-input.ts';
import {unconfiguredQuote} from './sales-unconfigured-quote.ts';
import {resolveVerifiedEstimatePricing} from './sales-verified-policy.ts';
import {SalePlaceRequired} from './sales-place-choice.ts';
import {SalesMoneyError} from './sales-money-reconcile.ts';
export type EstimatePriceAction='estimates.create'|'estimates.edit';
function fields(v:unknown,allowed:readonly string[],field:string){if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).some(k=>!allowed.includes(k)))throw new SalesInputError(field,'Review the estimate details; checkout fields are not supported.');return v as Record<string,unknown>;}
export function parseEstimatePriceInput(v:unknown){
 const x=fields(v,['branchId','customerId','lines','billRuleRef','placeOfSupplyCode','date','notes'],'estimate');
 if(!Array.isArray(x.lines)||x.lines.length<1||x.lines.length>100)throw new SalesInputError('lines','Add between 1 and 100 estimate items.');
 const lines=x.lines.map(l=>fields(l,['lineKey','skuId','unitId','qty','requestedUnitPriceMinor','itemRuleRef'],'lines'));
 const normalized=parseSaleQuote({branchId:x.branchId,customerId:x.customerId,lines,billRuleRef:x.billRuleRef,placeOfSupplyCode:x.placeOfSupplyCode,deliveryRequired:false,payments:[]});
 if(typeof x.date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(x.date)||x.date.startsWith('0000-'))throw new SalesInputError('date','Choose a valid estimate date.');
 const d=new Date(x.date+'T00:00:00Z');if(!Number.isFinite(+d)||d.toISOString().slice(0,10)!==x.date)throw new SalesInputError('date','Choose a valid estimate date.');
 let notes:string|undefined;if(x.notes!==undefined){if(typeof x.notes!=='string'||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\p{Surrogate}]/u.test(x.notes))throw new SalesInputError('notes','Enter valid estimate notes.');notes=x.notes.replace(/\r\n?/g,'\n').trim();if([...notes].length>1000)throw new SalesInputError('notes','Enter up to 1000 characters.');if(!notes)notes=undefined;}
 return {branchId:normalized.branchId,customerId:normalized.customerId,lines:normalized.lines.map(({serialUnitRefs:_,...line})=>line),...(normalized.billRuleRef===undefined?{}:{billRuleRef:normalized.billRuleRef}),...(normalized.placeOfSupplyCode===undefined?{}:{placeOfSupplyCode:normalized.placeOfSupplyCode}),date:x.date,...(notes===undefined?{}:{notes})};
}
/** BE13 receiving price envelope. Only an authorized estimate caller may use it in
 * its current owner transaction. No stock, serial, coupon, wallet, payment, numbering,
 * booking or sale mutation; no estimate action is registered by this source. */
type Env=Readonly<Record<string,string|undefined>>;
async function quoteEstimatePrice(actor:AuthorizedIdentity,purpose:'ESTIMATE',action:EstimatePriceAction,raw:unknown,tx:Tx,env:Env,expires:number){
 if(purpose!=='ESTIMATE'||action!=='estimates.create'&&action!=='estimates.edit')throw denied();
 requireActions(actor,action,'customers.lookup','products.pricing.view');
 let x:ReturnType<typeof parseEstimatePriceInput>;try{x=parseEstimatePriceInput(raw);}catch(e){if(e instanceof SalesInputError)throw invalid(e.field,e.message);throw e;}
 const branch=await estimatePricingLocation(tx,actor,x.branchId,action);
 const customer=await customerSnapshot(actor,x.branchId,x.customerId,tx,action);
 const priced=await prepareEstimatePriceLines(actor,action,x.branchId,x.lines,tx);
 if(!priced)throw new ApiFault(409,{code:'PRICE_CONFIG_REQUIRED',message:'Complete the selling price setup for the selected items.'});
 const clock=await tx.raw("SELECT to_char(clock_timestamp() AT TIME ZONE 'Asia/Kolkata','YYYY-MM-DD') AS business_date");
 const date=String(clock.rows[0].business_date);
 let legal:Awaited<ReturnType<typeof resolveVerifiedEstimatePricing>>=null,place:SalePlaceRequired|undefined;
 try{legal=await resolveVerifiedEstimatePricing(tx,branch,x,priced,date);}catch(e){if(e instanceof SalePlaceRequired)place=e;else throw e;}
 const discounts=await quoteEstimateDiscount(actor,action,x.branchId,{lines:x.lines.map(l=>({lineKey:l.lineKey,skuId:l.skuId,unitId:l.unitId,qty:l.qty,selectedItemRuleRef:l.itemRuleRef,requestedUnitPriceMinor:l.requestedUnitPriceMinor})),selectedBillRuleRef:x.billRuleRef},tx);
 if(discounts.status!=='OK')throw new ApiFault(discounts.status==='DENIED'?403:409,{code:'DISCOUNT_'+discounts.status,message:discounts.message});
 const commercialAmounts=new Map(discounts.lines.map(l=>[l.lineKey,l]));const commercial=x.lines.map((l,i)=>{const p=priced[i]!,a=commercialAmounts.get(l.lineKey)!;return {lineKey:l.lineKey,productLabel:p.skuName,qty:l.qty,unitLabel:p.unitLabel,baseQty:p.baseQty,unitPriceMinor:p.unitPriceMinor,grossMinor:a.grossMinor,itemDiscountMinor:a.itemDiscountMinor,billDiscountMinor:a.billDiscountMinor,netInclusiveMinor:a.netInclusiveMinor,serials:[]};});
 const preview=unconfiguredQuote(commercial,discounts,branch.registration!==null);
 if(!legal){const common={lines:preview.lines.map(({serials:_,...line})=>line),grossMinor:preview.grossMinor,discountMinor:preview.discountMinor,netInclusiveMinor:preview.netInclusiveMinor,allowedActions:[] as string[]};return {quote:place?{...common,status:'PLACE_REQUIRED' as const,message:place.message,placeOptions:place.options}:{...common,status:'CONFIG_REQUIRED' as const,message:'Verified tax and document setup is required before saving or printing this estimate.'},snapshot:null};}
 let amounts:ReturnType<typeof legal.calculate>;try{amounts=legal.calculate(discounts);}catch(e){if(e instanceof SalesMoneyError)throw invalid('quote',e.message);throw e;}
 const lines=commercial.map(({serials:_,netInclusiveMinor:_commercialNet,...l},i)=>{const m=amounts.money[i]!;return {...l,basis:m.basis,taxableMinor:m.taxableMinor,postTaxDiscountMinor:m.postTaxDiscountMinor,cgstMinor:m.cgstMinor,sgstMinor:m.sgstMinor,igstMinor:m.igstMinor,taxMinor:String(BigInt(m.cgstMinor)+BigInt(m.sgstMinor)+BigInt(m.igstMinor)),lineTotalMinor:m.linePayableMinor};});
 const digest=createHmac('sha256',requireAdminKeys(env).operation).update(JSON.stringify(['BE13_ESTIMATE_REVIEW_V1',actor.user.id,actor.role.id,action,x,date,customer.version,legal.factsDigest,priced.map(p=>[p.skuId,p.skuVersion,p.familyVersion,p.priceVersion,p.numerator,p.denominator]),discounts.revisionFingerprint,amounts.money,amounts.totals,expires])).digest('hex');
 const quote={status:'REVIEWED' as const,lines,...amounts.totals,placeOfSupplyCode:legal.placeOfSupplyCode,placeOptions:legal.placeOptions,fingerprint:'v1.'+expires+'.'+digest,expiresAt:new Date(expires).toISOString(),allowedActions:[] as string[]};
 // Internal save facts from the same locked owner reads and calculation. No
 // minimum price, cost, stock, raw rule configuration or receipt data.
 const snapshot={input:x,customer:{id:customer.id,name:customer.name,mobile:customer.mobile,address:customer.address,version:customer.version},branch:{id:branch.id,name:branch.name,registration:branch.registration},businessDate:date,policy:amounts.policySnapshot,legalFactsDigest:legal.factsDigest,
  lines:priced.map((p,i)=>({lineKey:x.lines[i]!.lineKey,skuId:p.skuId,unitId:x.lines[i]!.unitId,numerator:p.numerator,denominator:p.denominator,product:{label:p.skuName,itemCode:p.itemCode,hsn:p.hsn,unitLabel:p.unitLabel},rate:{skuVersion:p.skuVersion,familyVersion:p.familyVersion,priceVersion:p.priceVersion},tax:amounts.lineTaxSnapshots[i]!,discount:{itemRuleRef:x.lines[i]!.itemRuleRef??null,billRuleRef:x.billRuleRef??null,revisionFingerprint:discounts.revisionFingerprint}}))};
 return {quote,snapshot};
}

export async function priceQuote(actor:AuthorizedIdentity,purpose:'ESTIMATE',action:EstimatePriceAction,raw:unknown,tx:Tx,env:Env=process.env){return (await quoteEstimatePrice(actor,purpose,action,raw,tx,env,Date.now()+300000)).quote;}
/** BE15 save owner must invoke inside its same authorized transaction. The
 * reviewed token is evidence only; all current facts are recalculated. */
export async function verifyEstimatePriceSnapshot(actor:AuthorizedIdentity,action:EstimatePriceAction,raw:unknown,token:unknown,tx:Tx,env:Env=process.env){
 const stale=()=>new ApiFault(409,{code:'ESTIMATE_REVIEW_REQUIRED',message:'The estimate changed or the review expired. Review the current estimate again.'});
 const m=typeof token==='string'?/^v1\.([1-9][0-9]{0,15})\.([0-9a-f]{64})$/.exec(token):null,now=Date.now();
 if(!m)throw stale();const expiry=Number(m[1]);if(!Number.isSafeInteger(expiry)||expiry<=now||expiry-now>300000)throw stale();
 const result=await quoteEstimatePrice(actor,'ESTIMATE',action,raw,tx,env,expiry),q=result.quote;
 if(q.status!=='REVIEWED'||!result.snapshot||Date.now()>=expiry||!timingSafeEqual(Buffer.from(q.fingerprint.split('.')[2]!,'hex'),Buffer.from(m[2]!,'hex')))throw stale();
 return {quote:q,snapshot:result.snapshot};
}

/** Compatibility projection: private persistence facts never enter the quote response. */
export async function verifyEstimatePriceQuote(actor:AuthorizedIdentity,action:EstimatePriceAction,raw:unknown,token:unknown,tx:Tx,env:Env=process.env){
 return (await verifyEstimatePriceSnapshot(actor,action,raw,token,tx,env)).quote;
}
