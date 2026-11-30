import type {AuthorizedIdentity,Tx} from '../identity/public.ts';
import {invalid,requireActions,denied} from '../identity/public.ts';
import {originalSaleCandidates,originalSaleEligibility} from '../sales/public.ts';
import {eligibleSoldReturnUnits} from '../inventory/public.ts';
import {buildReturnEligibility,validateReturnSelection,ReturnEligibilityError} from './return-eligibility.ts';
type PriorRow={source_sale_line_id:string;base_qty:string;unit_id:string|null};
function checked<T>(fn:()=>T):T{try{return fn();}catch(e){if(e instanceof ReturnEligibilityError)throw invalid(e.field,e.message);throw e;}}
/** BE16 owns cumulative history; source invoice and physical facts come only
 * through approved owner facades. Same identity-guarded transaction throughout.
 * Read/quote take a shared original-sale header lock, never upgrade it. */
export async function returnSource(tx:Tx,a:AuthorizedIdentity,branchId:string,saleRef:string,purpose:'lookup'|'quote'){
 if(purpose!=='lookup'&&purpose!=='quote')throw invalid('request','Review the return request.');
 const source=await originalSaleEligibility(tx,a,branchId,saleRef,purpose);
 const prior=await tx('sales_returns_line').where({original_sale_id:source.saleRef}).select('source_sale_line_id','unit_id',tx.raw('sum(base_qty)::text AS base_qty')).groupBy('source_sale_line_id','unit_id').orderBy('source_sale_line_id').orderBy('unit_id').limit(601) as PriorRow[];
 if(prior.length>600)throw invalid('lines','The original return history could not be confirmed.');
 const units=await eligibleSoldReturnUnits(tx,a,source.branchId,source.saleRef,source.lines.flatMap(l=>l.unitRefs.map(unitRef=>({unitRef,skuId:l.skuId,sourceLineId:l.sourceLineId}))));
 const eligibility=checked(()=>buildReturnEligibility(source.lines,prior.map(r=>({sourceLineId:r.source_sale_line_id,baseQty:String(r.base_qty),unitRef:r.unit_id})),units.map(u=>u.unitRef)));
 return {source,eligibility,units};
}
export async function lookupReturnInvoices(tx:Tx,a:AuthorizedIdentity,branchId:string,invoiceSearch:unknown){
 return originalSaleCandidates(tx,a,branchId,invoiceSearch);
}
export async function returnEligibleDetail(tx:Tx,a:AuthorizedIdentity,branchId:string,saleRef:string){
 const {source,eligibility,units}=await returnSource(tx,a,branchId,saleRef,'lookup');
 const byLine=new Map(eligibility.map(l=>[l.sourceLineId,l])),byUnit=new Map(units.map(u=>[u.unitRef,u]));
 return {saleRef:source.saleRef,branchId:source.branchId,invoiceDisplay:source.invoiceDisplay,businessDate:source.businessDate,customerName:source.customerName,originalPayableMinor:source.payableMinor,originalPaidMinor:source.paidMinor,financeLinked:source.expectedFinanceMinor!=='0',lines:source.lines.map(l=>{const e=byLine.get(l.sourceLineId)!;return {sourceLineId:l.sourceLineId,productName:l.productName,unitLabel:l.unitLabel,kind:l.kind,serialized:l.serialized,originalBaseQty:l.baseQty,remainingBaseQty:e.remainingBaseQty,eligibleUnits:e.eligibleUnitRefs.map(u=>byUnit.get(u)!)};})};
}
/** Selection is reviewed without mutation. Until an actual verified return
 * policy is bound, do not invent refundable amounts or a completion fingerprint. */
export async function reviewReturnEligibility(tx:Tx,a:AuthorizedIdentity,branchId:string,saleRef:string,lines:unknown,reason:unknown,settlement:unknown){
 requireActions(a,'sales_returns.view','sales_returns.lookup','sales_returns.quote');
 if(typeof reason!=='string'||!reason.trim()||[...reason.trim()].length>500||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\p{Surrogate}]/u.test(reason))throw invalid('reason','Enter a return reason of up to 500 characters.');
 if(!Array.isArray(settlement)||settlement.length>20)throw invalid('settlement','Review the proposed settlement.');
 // No settlement authority is delivered by US001. Never silently accept a requested refund or credit.
 if(settlement.length)throw denied();
 const {source,eligibility}=await returnSource(tx,a,branchId,saleRef,'quote');
 const selection=checked(()=>validateReturnSelection(eligibility,lines));
 return {status:'CONFIG_REQUIRED' as const,invoiceDisplay:source.invoiceDisplay,selection,message:'Return financial rules must be configured and verified before calculating or completing this return.'};
}
