import type {AuthorizedIdentity,Tx} from '../identity/public.ts';
import {denied,invalid,requireActions} from '../identity/public.ts';
import {originalPurchaseCandidates,originalPurchaseEligibility,hasLaterPurchaseSettlement} from '../purchases/public.ts';
import {eligiblePurchaseReturnStock} from '../inventory/public.ts';
import {buildPurchaseReturnEligibility,validatePurchaseReturnSelection,PurchaseReturnEligibilityError} from './purchase-return-eligibility.ts';
type PriorRow={source_purchase_line_id:string;base_qty:string;unit_id:string|null};
function checked<T>(fn:()=>T):T{try{return fn();}catch(e){if(e instanceof PurchaseReturnEligibilityError)throw invalid(e.field,e.message);throw e;}}
/** BE17 owns posted return history; source and stock facts come only from their owners.
 * Completion must obtain the exclusive source lock and later sorted inventory locks. */
export async function purchaseReturnSource(tx:Tx,a:AuthorizedIdentity,locationId:string,purchaseRef:string,purpose:'lookup'|'quote'|'complete'){
 if(purpose!=='lookup'&&purpose!=='quote'&&purpose!=='complete')throw invalid('request','Review the purchase return request.');
 const source=await originalPurchaseEligibility(tx,a,locationId,purchaseRef,purpose);
 const prior=await tx('purchase_returns_line').where({original_purchase_id:source.purchaseRef})
  .select('source_purchase_line_id','unit_id',tx.raw('sum(base_qty)::text AS base_qty'))
  .groupBy('source_purchase_line_id','unit_id').orderBy('source_purchase_line_id').orderBy('unit_id').limit(601) as PriorRow[];
 if(prior.length>600)throw invalid('lines','The original purchase return history could not be confirmed.');
 const stock=await eligiblePurchaseReturnStock(tx,a,source.locationId,source.purchaseRef,source.lines);
 const eligibility=checked(()=>buildPurchaseReturnEligibility(source.lines,prior.map(r=>({sourceLineId:r.source_purchase_line_id,baseQty:String(r.base_qty),unitRef:r.unit_id})),stock));
 return {source,eligibility,stock};
}
export async function lookupPurchaseReturnInvoices(tx:Tx,a:AuthorizedIdentity,locationId:string,invoiceSearch:unknown){
 return originalPurchaseCandidates(tx,a,locationId,invoiceSearch);
}
export async function purchaseReturnEligibleDetail(tx:Tx,a:AuthorizedIdentity,locationId:string,purchaseRef:string){
 const {source,eligibility,stock}=await purchaseReturnSource(tx,a,locationId,purchaseRef,'lookup');
 const byLine=new Map(eligibility.map(l=>[l.sourceLineId,l])),byStock=new Map(stock.map(l=>[l.sourceLineId,l]));
 return {purchaseRef:source.purchaseRef,locationId:source.locationId,invoiceDisplay:source.invoiceDisplay,invoiceDate:source.invoiceDate,supplierName:source.supplierName,
  ...(source.payableMinor!==undefined?{originalPayableMinor:source.payableMinor,originalPaidMinor:source.paidMinor}:{}),
  lines:source.lines.map(l=>{
   const e=byLine.get(l.sourceLineId)!,current=byStock.get(l.sourceLineId)!,allowed=new Set(e.eligibleUnitRefs);
   return {sourceLineId:l.sourceLineId,productName:l.productName,unitLabel:l.unitLabel,kind:l.kind,serialized:l.serialized,originalBaseQty:l.baseQty,
    remainingBaseQty:e.remainingBaseQty,eligibleBaseQty:e.eligibleBaseQty,...(e.currentAvailableBaseQty!==undefined?{currentAvailableBaseQty:e.currentAvailableBaseQty}:{}),
    eligibleUnits:current.eligibleUnits.filter(u=>allowed.has(u.unitRef)),...(l.financial?{originalPayableMinor:l.financial.payableMinor}:{})};
  })};
}
export function purchaseReturnReason(raw:unknown){
 if(typeof raw!=='string'||!raw.trim()||[...raw.trim()].length>500||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\p{Surrogate}]/u.test(raw))throw invalid('reason','Enter a purchase return reason of up to 500 characters.');
 return raw.trim();
}
/** Read-only selection; no actual supplier settlement or policy is delivered by US001. */
export async function reviewPurchaseReturnEligibility<T>(tx:Tx,a:AuthorizedIdentity,locationId:string,purchaseRef:string,lines:unknown,reason:unknown,settlement:unknown,financial?: (tx:Tx,a:AuthorizedIdentity,source:Awaited<ReturnType<typeof originalPurchaseEligibility>>,selection:ReturnType<typeof validatePurchaseReturnSelection>,reason:string,settlement:unknown)=>Promise<T>){
 requireActions(a,'purchase_returns.view','purchase_returns.lookup','purchase_returns.quote','purchases.cost_view');
 const normalizedReason=purchaseReturnReason(reason);
 if(!Array.isArray(settlement)||settlement.length>20)throw invalid('settlement','Review the proposed supplier settlement.');
 if(settlement.length&&!financial)throw denied();
 const {source,eligibility}=await purchaseReturnSource(tx,a,locationId,purchaseRef,'quote');
 const selection=checked(()=>validatePurchaseReturnSelection(eligibility,lines));
 if(await hasLaterPurchaseSettlement(tx,source.purchaseRef))return {status:'CONFIG_REQUIRED' as const,invoiceDisplay:source.invoiceDisplay,selection,message:'Payment history needs verification before this purchase return can be completed.'};
 if(financial)return financial(tx,a,source,selection,normalizedReason,settlement);
 return {status:'CONFIG_REQUIRED' as const,invoiceDisplay:source.invoiceDisplay,selection,message:'Verified supplier return and settlement rules are required before calculating or completing this purchase return.'};
}
