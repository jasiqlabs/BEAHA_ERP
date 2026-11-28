import type {AuthorizedIdentity,Tx} from '../identity/public.ts';
import {denied,invalid,requireActions} from '../identity/public.ts';
import {resolveScope} from '../locations/public.ts';
import {customerSnapshot} from '../customers/public.ts';
import {prepareEstimatePriceLines,estimateTaxReadiness} from '../products/public.ts';
import {quoteEstimateDiscount} from '../discounts/public.ts';
import {ApiFault} from '../../platform/http-fault.ts';
import {parseSaleQuote,SalesInputError} from './sales-quote-input.ts';
import {unconfiguredQuote} from './sales-unconfigured-quote.ts';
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
export async function priceQuote(actor:AuthorizedIdentity,purpose:'ESTIMATE',action:EstimatePriceAction,raw:unknown,tx:Tx){
 if(purpose!=='ESTIMATE'||action!=='estimates.create'&&action!=='estimates.edit')throw denied();
 requireActions(actor,action,'customers.lookup','products.pricing.view');
 let x:ReturnType<typeof parseEstimatePriceInput>;try{x=parseEstimatePriceInput(raw);}catch(e){if(e instanceof SalesInputError)throw invalid(e.field,e.message);throw e;}
 const branch=await resolveScope(actor,action,x.branchId,'CURRENT_READ',tx);if(branch.type!=='BRANCH')throw denied();
 await customerSnapshot(actor,x.branchId,x.customerId,tx,action);
 const priced=await prepareEstimatePriceLines(actor,action,x.branchId,x.lines,tx);
 if(!priced)throw new ApiFault(409,{code:'PRICE_CONFIG_REQUIRED',message:'Complete the selling price setup for the selected items.'});
 const clock=await tx.raw("SELECT to_char(clock_timestamp() AT TIME ZONE 'Asia/Kolkata','YYYY-MM-DD') AS business_date");
 await estimateTaxReadiness(actor,action,x.branchId,priced.map(p=>p.taxClassId),String(clock.rows[0].business_date),tx);
 const discounts=await quoteEstimateDiscount(actor,action,x.branchId,{lines:x.lines.map(l=>({lineKey:l.lineKey,skuId:l.skuId,unitId:l.unitId,qty:l.qty,selectedItemRuleRef:l.itemRuleRef,requestedUnitPriceMinor:l.requestedUnitPriceMinor})),selectedBillRuleRef:x.billRuleRef},tx);
 if(discounts.status!=='OK')throw new ApiFault(discounts.status==='DENIED'?403:409,{code:'DISCOUNT_'+discounts.status,message:discounts.message});
 const amounts=new Map(discounts.lines.map(l=>[l.lineKey,l]));const commercial=x.lines.map((l,i)=>{const p=priced[i]!,a=amounts.get(l.lineKey)!;return {lineKey:l.lineKey,productLabel:p.skuName,qty:l.qty,unitLabel:p.unitLabel,baseQty:p.baseQty,unitPriceMinor:p.unitPriceMinor,grossMinor:a.grossMinor,itemDiscountMinor:a.itemDiscountMinor,billDiscountMinor:a.billDiscountMinor,netInclusiveMinor:a.netInclusiveMinor,serials:[]};});
 const preview=unconfiguredQuote(commercial,discounts,branch.registration!==null);
 return {status:preview.status,message:'Verified tax and document setup is required before saving or printing this estimate.',lines:preview.lines.map(({serials:_,...line})=>line),grossMinor:preview.grossMinor,discountMinor:preview.discountMinor,netInclusiveMinor:preview.netInclusiveMinor,allowedActions:[] as string[]};
}
