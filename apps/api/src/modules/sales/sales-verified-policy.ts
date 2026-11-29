import {createHash} from 'node:crypto';
import {getTaxPolicy} from '../products/public.ts';
import type {ResolveVerifiedSalePolicy} from './sales-checkout-core.ts';
import {currentSaleSeries} from './sales-billing-policy.ts';
import {calculateRetailBill} from './sales-inclusive-calculation.ts';
import type {InclusiveRetailPolicy,InclusiveTaxInput} from './sales-inclusive-calculation.ts';
import {SalePlaceRequired} from './sales-place-choice.ts';
import {saleMinor} from './sales-quote-input.ts';
import {supportsInvoice,RECEIPT_TEMPLATE} from './sales-print-template.ts';
import {ApiFault} from '../../platform/http-fault.ts';
type Configured=Extract<Awaited<ReturnType<typeof getTaxPolicy>>,{state:'CONFIGURED'}>;
type CheckoutRule={invoiceFormat:'PREFIX_COUNTER';counterWidth:number;receiptFormat:'INVOICE_ORDINAL';receiptPrefix:string;receiptSeparator:'-'|'/';receiptTemplateRevision:string;allowUnpaid:boolean;placeModes:Record<string,'INTRA_STATE'|'INTER_STATE'|'LAWFUL_NON_GST'>;placeLabels:Record<string,string>;defaultPlaceCode?:string};
const config=()=>new ApiFault(409,{code:'CONFIG_REQUIRED',message:'Complete the verified tax and billing document setup before final billing.'});
function record(v:unknown):v is Record<string,unknown>{return !!v&&typeof v==='object'&&!Array.isArray(v)&&[Object.prototype,null].includes(Object.getPrototypeOf(v));}
function label(v:unknown,max:number):v is string{return typeof v==='string'&&v.trim()===v&&v.length>0&&[...v].length<=max&&!/[\u0000-\u001f\u007f]/.test(v);}
function stateCode(v:unknown):v is string{return typeof v==='string'&&/^[0-9]{2}$/.test(v);}
export function parseVerifiedCheckoutRule(value:unknown):CheckoutRule|null{
 if(!record(value)||Object.keys(value).some(k=>!['invoiceFormat','counterWidth','receiptFormat','receiptPrefix','receiptSeparator','receiptTemplateRevision','allowUnpaid','placeModes','placeLabels','defaultPlaceCode'].includes(k)))return null;
 if(value.invoiceFormat!=='PREFIX_COUNTER'||typeof value.counterWidth!=='number'||!Number.isInteger(value.counterWidth)||value.counterWidth<0||value.counterWidth>16||value.receiptFormat!=='INVOICE_ORDINAL'||!label(value.receiptPrefix,40)||!['-','/'].some(s=>s===value.receiptSeparator)||!label(value.receiptTemplateRevision,160)||typeof value.allowUnpaid!=='boolean'||!record(value.placeModes)||!record(value.placeLabels))return null;
 const places=Object.entries(value.placeModes),labels=value.placeLabels;
 if(Object.keys(labels).length!==places.length||places.some(([k])=>!Object.hasOwn(labels,k)||!label(labels[k],120)))return null;
 if(!places.length||places.length>40||places.some(([k,v])=>!stateCode(k)||!['INTRA_STATE','INTER_STATE','LAWFUL_NON_GST'].some(s=>s===v)))return null;
 if(value.defaultPlaceCode!==undefined&&(!stateCode(value.defaultPlaceCode)||!Object.hasOwn(value.placeModes,value.defaultPlaceCode)))return null;
 return {invoiceFormat:'PREFIX_COUNTER',counterWidth:value.counterWidth,receiptFormat:'INVOICE_ORDINAL',receiptPrefix:value.receiptPrefix,receiptSeparator:value.receiptSeparator as '-'|'/',receiptTemplateRevision:value.receiptTemplateRevision,allowUnpaid:value.allowUnpaid,placeModes:Object.fromEntries(places) as CheckoutRule['placeModes'],placeLabels:labels as Record<string,string>,...(value.defaultPlaceCode===undefined?{}:{defaultPlaceCode:value.defaultPlaceCode})};
}
/** Each supported variant is explicit in the BE05 protected revision. No
 * fallback is chosen from a missing or unknown strategy key. */
function policyFor(key:Configured['strategyKey']):InclusiveRetailPolicy{
 const [basis,treatment,paise,component,rupee]=key.split('_');
 if(!['INCL','EXCL'].includes(basis??'')||!['REDUCING','NONREDUCING'].includes(treatment??'')||paise!=='UP'||!['CGST','SGST'].includes(component??'')||!['UP','DOWN'].includes(rupee??''))throw config();
 return {discountTreatment:treatment==='REDUCING'?'REDUCES_TAXABLE_VALUE':'NON_REDUCING_POST_TAX',paiseTie:'UP',componentTie:component==='CGST'?'CGST_FIRST':'SGST_FIRST',rupeeTie:rupee==='UP'?'UP':'DOWN'};
}
export function verifiedDocumentNumbers(rule:CheckoutRule,prefix:string,counter:string,classification:'GST'|'LAWFUL_NON_GST',paymentCount:number){
 const n=saleMinor(counter,'invoiceNumber',true),invoiceDisplay=prefix+n.padStart(rule.counterWidth,'0');
 if(!label(invoiceDisplay,classification==='GST'?16:120)||classification==='GST'&&!/^[A-Za-z0-9/-]+$/.test(invoiceDisplay)||!Number.isInteger(paymentCount)||paymentCount<0||paymentCount>20)throw config();
 const receipts=Array.from({length:paymentCount},(_,i)=>({display:rule.receiptPrefix+invoiceDisplay+rule.receiptSeparator+String(i+1),templateRevision:rule.receiptTemplateRevision}));
 if(receipts.some(r=>!label(r.display,120)))throw config();
 return {invoiceDisplay,receipts};
}
/** Real protected owner composition, without a business default. Current
 * registration, product revisions and verified numbering/date/place rule must
 * all agree. The caller holds identity/location/customer/product locks. */
type Args=Parameters<ResolveVerifiedSalePolicy>;
async function resolveRetailFacts(tx:Args[0],seller:Args[2],input:Pick<Args[3],'branchId'|'placeOfSupplyCode'> & {lines:readonly {lineKey:string}[]},priced:readonly {taxClassId:string|null}[],businessDate:string,purpose:'SALE'|'ESTIMATE'){
 const reg=seller.registration;if(!reg||seller.id!==input.branchId||!seller.active||!priced.length||priced.some(p=>!p.taxClassId))return null;
 const ids=[...new Set(priced.map(p=>p.taxClassId!))].sort(),policies=new Map<string,Configured>();
 for(const id of ids){const p=await getTaxPolicy(id,businessDate,tx);if(p.state!=='CONFIGURED')return null;policies.set(id,p);}
 const snapshots=priced.map(p=>policies.get(p.taxClassId!)!);
 const classification=snapshots[0]!.classification,strategyKey=snapshots[0]!.strategyKey;
 if(snapshots.some(p=>p.classification!==classification))throw new ApiFault(409,{code:'MIXED_BILLING_CLASS',message:'Create separate bills for GST and non-GST items.'});
 if(snapshots.some(p=>p.strategyKey!==strategyKey))return null;
 const candidates=purpose==='SALE'?await tx.raw(`SELECT p.policy_ref,p.financial_year_key,p.checkout_rule
 FROM sales_series_binding b JOIN sales_series s ON s.id=b.series_id AND s.active
 JOIN sales_verified_series_policy p ON p.policy_ref=s.approved_document_policy_ref AND p.active
 WHERE b.location_id=?::uuid AND p.registration_id=?::uuid AND p.registration_version=?::bigint
 AND p.classification=? AND p.valid_from<=?::date AND p.valid_to>?::date
 AND p.checkout_rule IS NOT NULL LIMIT 2`,[seller.id,reg.id,reg.version,classification,businessDate,businessDate]):await tx.raw(`SELECT p.policy_ref,p.financial_year_key,p.checkout_rule
 FROM sales_verified_series_policy p WHERE p.registration_id=?::uuid AND p.registration_version=?::bigint
 AND p.classification=? AND p.active AND p.valid_from<=?::date AND p.valid_to>?::date AND p.checkout_rule IS NOT NULL LIMIT 2`,[reg.id,reg.version,classification,businessDate,businessDate]);
 if(candidates.rows.length!==1)return null;
 const row=candidates.rows[0],rule=parseVerifiedCheckoutRule(row.checkout_rule);
 if(!rule)return null;
 const series=purpose==='SALE'?await currentSaleSeries(tx,{branchId:seller.id,registrationId:reg.id,registrationVersion:reg.version,financialYearKey:String(row.financial_year_key),classification}):null;
 if(purpose==='SALE'&&(!series||series.documentPolicyRef!==row.policy_ref||!supportsInvoice(classification,series.templateRevision)||rule.receiptTemplateRevision!==RECEIPT_TEMPLATE))return null;
 const placeOptions=Object.entries(rule.placeLabels).sort(([a],[b])=>a.localeCompare(b)).map(([code,label])=>({code,label}));
 const place=input.placeOfSupplyCode??rule.defaultPlaceCode;
 if(!place||!Object.hasOwn(rule.placeModes,place))throw new SalePlaceRequired(placeOptions);
 const mode=rule.placeModes[place]!;
 if(classification==='GST'){
  if(!stateCode(reg.stateCode)||typeof reg.gstin!=='string'||!reg.gstin.startsWith(reg.stateCode)||!/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][A-Z0-9]Z[A-Z0-9]$/.test(reg.gstin))return null;
  if(mode!==(place===reg.stateCode?'INTRA_STATE':'INTER_STATE'))return null;
 }else if(mode!=='LAWFUL_NON_GST')return null;
 const policy=policyFor(strategyKey);
 const factsDigest=createHash('sha256').update(JSON.stringify(['BE13_LEGAL_V1',purpose,series,reg.id,reg.version,row.policy_ref,rule,place,mode,snapshots])).digest('hex');
 const taxes:InclusiveTaxInput[]=snapshots.map(p=>p.classification==='LAWFUL_NON_GST'?{classification:'LAWFUL_NON_GST'}:mode==='INTRA_STATE'?{classification:'GST',supply:'INTRA_STATE',totalBps:p.rateBps,cgstBps:p.cgstBps,sgstBps:p.sgstBps,igstBps:0}:{classification:'GST',supply:'INTER_STATE',totalBps:p.rateBps,cgstBps:0,sgstBps:0,igstBps:p.igstBps});
 return {series,rule,classification,factsDigest,placeOfSupplyCode:place,placeOptions,
  calculate(discount:{lines:readonly {lineKey:string;grossMinor:string;itemDiscountMinor:string;billDiscountMinor:string}[]}){
   const amounts=calculateRetailBill(input.lines.map((l,i)=>{const d=discount.lines.find(v=>v.lineKey===l.lineKey),p=snapshots[i]!;if(!d)throw config();return {lineKey:l.lineKey,grossMinor:d.grossMinor,itemDiscountMinor:d.itemDiscountMinor,billDiscountMinor:d.billDiscountMinor,basis:p.classification==='GST'?p.basis:'INCLUSIVE',tax:taxes[i]!};}),policy);
   return {...amounts,lineTaxSnapshots:snapshots.map((p,i)=>({...p,applied:taxes[i],placeOfSupplyCode:place})),policySnapshot:{strategyKey,policy,placeOfSupplyCode:place,placeOfSupplyLabel:rule.placeLabels[place],documentPolicyRef:String(row.policy_ref),...(series?{templateRevision:series.templateRevision,allowUnpaid:rule.allowUnpaid}:{})}};
  }};
}

/** Estimate price-only context: no binding lookup, sequence lock, invoice or payment. */
export function resolveVerifiedEstimatePricing(tx:Args[0],seller:Args[2],input:Pick<Args[3],'branchId'|'placeOfSupplyCode'> & {lines:readonly {lineKey:string}[]},priced:readonly {taxClassId:string|null}[],businessDate:string){return resolveRetailFacts(tx,seller,input,priced,businessDate,'ESTIMATE');}
export const resolveVerifiedSalePolicy:ResolveVerifiedSalePolicy=async(tx,_a,seller,input,priced,businessDate)=>{
 const facts=await resolveRetailFacts(tx,seller,input,priced,businessDate,'SALE');if(!facts?.series)return null;
 if(facts.classification==='GST'&&priced.some(p=>typeof p.hsn!=='string'||!p.hsn.trim()||p.hsn.length>16))throw new ApiFault(409,{code:'DOCUMENT_CONFIG_REQUIRED',message:'Complete the HSN/SAC information for the selected taxable items before reviewing the bill.'});
 const series=facts.series,rule=facts.rule;
 return {series,factsDigest:facts.factsDigest,allowUnpaid:rule.allowUnpaid,placeOfSupplyCode:facts.placeOfSupplyCode,placeOptions:facts.placeOptions,calculate:(_priced,discount)=>facts.calculate(discount),format:(counter,payments,includeFinance)=>{const result=verifiedDocumentNumbers(rule,series.prefix,counter,facts.classification,payments.length+(includeFinance?1:0));return includeFinance?{invoiceDisplay:result.invoiceDisplay,receipts:result.receipts.slice(0,-1),financeReceipt:result.receipts.at(-1)!}:result;}};
};
