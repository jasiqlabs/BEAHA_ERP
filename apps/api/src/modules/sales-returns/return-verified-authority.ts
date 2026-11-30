import {createHash} from 'node:crypto';
import type {ReturnReviewSource,VerifiedReturnAuthority} from './return-financial-review.ts';
import type {ReturnFinancialResolver} from './return-source-service.ts';

const MAX=9223372036854775807n;
const digest=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{64}$/.test(v);
const amount=(v:unknown):v is string=>typeof v==='string'&&/^(0|[1-9][0-9]{0,18})$/.test(v)&&BigInt(v)<=MAX;
type AuthorityRow={original_sale_id:string;branch_id:string;classification:string;policy_revision:string;verification_ref:string;source_digest:string;document_rule:string;eligible_received_minor:string;active:boolean};
/** Only ordered immutable monetary facts from the owner facade; never serialize
 * the wider source object, customer name, customer ID or current prices. */
export function returnAuthoritySourceDigest(s:ReturnReviewSource){
 return createHash('sha256').update(JSON.stringify(['BE16_ORDINARY_AUTHORITY_V1',s.saleRef,s.branchId,s.classification,s.roundingAdjustmentMinor,s.payableMinor,s.paidMinor,s.expectedFinanceMinor,s.lines.map(l=>[l.sourceLineId,l.baseQty,l.priceBasis,l.preDiscountMinor,l.itemDiscountMinor,l.billDiscountMinor,l.postTaxDiscountMinor,l.taxableMinor,l.cgstMinor,l.sgstMinor,l.igstMinor,l.linePayableMinor])])).digest('hex');
}
export function matchVerifiedReturnAuthority(s:ReturnReviewSource,row:AuthorityRow|undefined):VerifiedReturnAuthority|null{
 if(!row||row.active!==true||row.original_sale_id!==s.saleRef||row.branch_id!==s.branchId||row.classification!==s.classification||!['GST','LAWFUL_NON_GST'].includes(s.classification)||s.expectedFinanceMinor!=='0'||row.document_rule!==(s.roundingAdjustmentMinor==='0'?'ZERO_ORIGINAL_ROUNDING':'CUMULATIVE_SIGNED_ROUNDING')||!digest(row.policy_revision)||!digest(row.verification_ref)||row.source_digest!==returnAuthoritySourceDigest(s)||!amount(row.eligible_received_minor)||!amount(s.paidMinor)||!amount(s.payableMinor)||BigInt(row.eligible_received_minor)>BigInt(s.paidMinor)||BigInt(s.paidMinor)>BigInt(s.payableMinor))return null;
 return {saleRef:s.saleRef,branchId:s.branchId,policyRevision:row.policy_revision,verificationRef:row.verification_ref,allocationRule:'CUMULATIVE_HALF_UP',documentRule:row.document_rule as VerifiedReturnAuthority['documentRule'],paymentRule:'VERIFIED_ORDINARY_RECEIVED_ENTITLEMENT',eligibleReceivedMinor:row.eligible_received_minor};
}
/** Called only after current return permission, original branch and immutable
 * sale lock. Protected evidence is read under the same identity-guarded UoW.
 * The operation key comes from the existing server-owned key configuration. */
export function createReturnFinancialResolver(operationKey:()=>Buffer,clock:()=>number=Date.now):ReturnFinancialResolver{
 return async(tx,_actor,source)=>{
  if(source.expectedFinanceMinor!=='0')return null;
  const rows=await tx('sales_returns_verified_authority').where({original_sale_id:source.saleRef,branch_id:source.branchId,classification:source.classification,active:true}).select('original_sale_id','branch_id','classification','policy_revision','verification_ref','source_digest','document_rule','eligible_received_minor','active').limit(2) as AuthorityRow[];
  if(rows.length!==1)return null;
  const policy=matchVerifiedReturnAuthority(source,rows[0]);if(!policy)return null;
  return {policy,key:operationKey(),now:clock()};
 };
}
