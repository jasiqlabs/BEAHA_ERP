import type {AuthorizedIdentity,Tx} from '../identity/public.ts';
import {invalid,requireActions,denied} from '../identity/public.ts';
import {originalSaleCandidates,originalSaleEligibility,hasLaterSaleSettlement} from '../sales/public.ts';
import {eligibleSoldReturnUnits} from '../inventory/public.ts';
import {buildReturnEligibility,validateReturnSelection,ReturnEligibilityError} from './return-eligibility.ts';
import {prepareFinancialReturn,signFinancialReturn} from './return-financial-review.ts';
import type {ReturnReviewSource,ReturnFinancialHistory,VerifiedReturnAuthority} from './return-financial-review.ts';
import {ReturnMoneyError} from './return-money-allocation.ts';
import {prepareReturnCompletion,ReturnCompletionError} from './return-completion-plan.ts';
import {ApiFault} from '../../platform/http-fault.ts';
type PriorRow={source_sale_line_id:string;base_qty:string;unit_id:string|null};
/** Server-only receiving seam. The registered resolver must match protected
 * exact-sale evidence; unverified statutory/finance variants remain unavailable. */
export type ReturnFinancialResolver=(tx:Tx,a:AuthorizedIdentity,source:ReturnReviewSource)=>Promise<{policy:VerifiedReturnAuthority;key:Buffer;now:number}|null>;
type PriorFinancialRow={source_sale_line_id:string;base_qty:string;discount_minor:string;post_tax_discount_minor:string;taxable_minor:string;cgst_minor:string;sgst_minor:string;igst_minor:string;total_minor:string};
async function financialHistory(tx:Tx,saleRef:string):Promise<ReturnFinancialHistory>{
 const rows=await tx('sales_returns_line').where({original_sale_id:saleRef}).select('source_sale_line_id',tx.raw('sum(base_qty)::text AS base_qty'),tx.raw('sum(allocated_discount_minor)::text AS discount_minor'),tx.raw('sum(allocated_post_tax_discount_minor)::text AS post_tax_discount_minor'),tx.raw('sum(allocated_taxable_minor)::text AS taxable_minor'),tx.raw('sum(allocated_cgst_minor)::text AS cgst_minor'),tx.raw('sum(allocated_sgst_minor)::text AS sgst_minor'),tx.raw('sum(allocated_igst_minor)::text AS igst_minor'),tx.raw('sum(allocated_total_minor)::text AS total_minor')).groupBy('source_sale_line_id').orderBy('source_sale_line_id').limit(101) as PriorFinancialRow[];
 const totals=await tx('sales_returns_document').where({original_sale_id:saleRef}).select(tx.raw('coalesce(sum(total_minor),0)::text AS total_minor'),tx.raw('coalesce(sum(refund_minor::numeric+credit_minor),0)::text AS settled_minor')).first() as {total_minor:string;settled_minor:string}|undefined;
 if(rows.length>100||!totals)throw invalid('review','The recorded return amounts could not be confirmed.');
 return {totalMinor:String(totals.total_minor),settledMinor:String(totals.settled_minor),lines:rows.map(r=>({sourceLineId:r.source_sale_line_id,baseQty:String(r.base_qty),discountMinor:String(r.discount_minor),postTaxDiscountMinor:String(r.post_tax_discount_minor),taxableMinor:String(r.taxable_minor),cgstMinor:String(r.cgst_minor),sgstMinor:String(r.sgst_minor),igstMinor:String(r.igst_minor),linePayableMinor:String(r.total_minor)}))};
}

function checked<T>(fn:()=>T):T{try{return fn();}catch(e){if(e instanceof ReturnEligibilityError)throw invalid(e.field,e.message);throw e;}}
/** BE16 owns cumulative history; source invoice and physical facts come only
 * through approved owner facades. Same identity-guarded transaction throughout.
 * Read/quote take a shared original-sale header lock, never upgrade it. */
export async function returnSource(tx:Tx,a:AuthorizedIdentity,branchId:string,saleRef:string,purpose:'lookup'|'quote'|'complete'){
 if(purpose!=='lookup'&&purpose!=='quote'&&purpose!=='complete')throw invalid('request','Review the return request.');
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
export async function reviewReturnEligibility(tx:Tx,a:AuthorizedIdentity,branchId:string,saleRef:string,lines:unknown,reason:unknown,settlement:unknown,resolveFinancial?:ReturnFinancialResolver){
 requireActions(a,'sales_returns.view','sales_returns.lookup','sales_returns.quote');
 const validatedReason=returnReason(reason);
 if(!Array.isArray(settlement)||settlement.length>20)throw invalid('settlement','Review the proposed settlement.');
 // No settlement authority is delivered by US001. Never silently accept a requested refund or credit.
 if(settlement.length)throw denied();
 const {source,eligibility}=await returnSource(tx,a,branchId,saleRef,'quote');
 const selection=checked(()=>validateReturnSelection(eligibility,lines));
 const unavailable={status:'CONFIG_REQUIRED' as const,invoiceDisplay:source.invoiceDisplay,selection,message:'Return financial rules must be configured and verified before calculating or completing this return.'};
 if(await hasLaterSaleSettlement(tx,source.saleRef))return {...unavailable,message:'Payment history needs verification before this return can be completed.'};
 if(!resolveFinancial)return unavailable;
 const authority=await resolveFinancial(tx,a,source);if(!authority)return unavailable;
 const history=await financialHistory(tx,source.saleRef);
 try{return signFinancialReturn(prepareFinancialReturn(source,history,selection,validatedReason,authority.policy,{actorId:a.user.id,roleId:a.role.id,policyVersion:a.policyVersion}),authority.now,authority.key);}
 catch(e){if(e instanceof ReturnMoneyError)return {...unavailable,message:e.message};throw e;}
}

function returnReason(reason:unknown){
 if(typeof reason!=='string'||!reason.trim()||[...reason.trim()].length>500||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\p{Surrogate}]/u.test(reason))throw invalid('reason','Enter a return reason of up to 500 characters.');
 return reason.trim();
}
/** Internal preflight only, never a route or a posting command. Acquire the
 * original-sale exclusive lock from its owner before refreshing eligibility,
 * protected financial authority and history. Caller retains the same Tx for
 * all subsequent verified effects; no settlement or source mutation here. */
export async function prepareLockedReturnCompletion(tx:Tx,a:AuthorizedIdentity,input:{branchId:string;originalSaleRef:string;lines:unknown;reason:unknown;settlement:unknown;reviewedFingerprint:unknown},resolveFinancial:ReturnFinancialResolver){
 requireActions(a,'sales_returns.view','sales_returns.lookup','sales_returns.quote','sales_returns.complete');
 const reason=returnReason(input.reason);
 const {source,eligibility}=await returnSource(tx,a,input.branchId,input.originalSaleRef,'complete');
 const selection=checked(()=>validateReturnSelection(eligibility,input.lines));
 if(await hasLaterSaleSettlement(tx,source.saleRef))throw new ApiFault(409,{code:'RETURN_CONFIG_REQUIRED',message:'Payment history needs verification before this return can be completed.'});
 const authority=await resolveFinancial(tx,a,source);
 if(!authority)throw new ApiFault(409,{code:'RETURN_CONFIG_REQUIRED',message:'Verified return financial rules are required before completing this return.'});
 const history=await financialHistory(tx,source.saleRef);
 try{
  const plan=prepareReturnCompletion({source,history,selection,reason,policy:authority.policy,actor:{actorId:a.user.id,roleId:a.role.id,policyVersion:a.policyVersion},actions:a.actions,fingerprint:input.reviewedFingerprint,now:authority.now,key:authority.key,settlement:input.settlement});
  return {source,history,selection,reason,policy:authority.policy,plan};
 }catch(e){if(e instanceof ReturnCompletionError){if(e.code==='ACCESS_DENIED')throw denied();if(e.code==='VALIDATION')throw invalid('settlement',e.message);throw new ApiFault(409,{code:e.code,message:e.message});}if(e instanceof ReturnMoneyError)throw invalid('review',e.message);throw e;}
}
