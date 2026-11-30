import {createHash} from 'node:crypto';
import type {VerifyReturnPosting} from './return-completion.ts';
import {returnAuthoritySourceDigest} from './return-verified-authority.ts';

type Prepared=Parameters<VerifyReturnPosting>[2];
type Row={verification_ref:string;original_sale_id:string;branch_id:string;actor_id:string;policy_revision:string;effect_digest:string;template_revision:string|null;active:boolean};
const hex=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{64}$/.test(v);
const money=(m:Prepared['plan']['rows'][number]['amounts'])=>[m.baseQty,m.grossMinor,m.discountMinor,m.preTaxDiscountMinor,m.postTaxDiscountMinor,m.taxableMinor,m.cgstMinor,m.sgstMinor,m.igstMinor,m.linePayableMinor];
/** Stable exact-effect evidence, not the expiring review fingerprint. The
 * current review, permission, original sale lock and amount cap are already
 * validated by the caller. Only protected operator evidence may authorize
 * the accounting/document treatment and actual recorded refund. */
export function returnPostingEffectDigest(actorId:string,p:Prepared){
 const {source,history,policy,selection,reason,plan}=p;
 return createHash('sha256').update(JSON.stringify(['BE16_RETURN_POSTING_EFFECT_V1',actorId,source.saleRef,source.branchId,returnAuthoritySourceDigest(source),policy.policyRevision,policy.verificationRef,policy.allocationRule,policy.documentRule,policy.paymentRule,policy.eligibleReceivedMinor,history.totalMinor,history.settledMinor,history.lines.map(l=>[l.sourceLineId,l.baseQty,l.discountMinor,l.postTaxDiscountMinor,l.taxableMinor,l.cgstMinor,l.sgstMinor,l.igstMinor,l.linePayableMinor]),reason,selection.map(l=>[l.sourceLineId,l.baseQty,l.unitRefs,l.condition]),plan.rows.map(l=>[l.sourceLineId,l.unitRef,l.condition,money(l.amounts)]),plan.totalMinor,plan.documentRoundingMinor,plan.refundMinor,plan.creditMinor,plan.entries.map(v=>[v.kind,v.amountMinor,v.modeLabel??null,v.reference??null])])).digest('hex');
}
export function matchReturnPostingEvidence(actorId:string,p:Prepared,row:Row|undefined,effect=returnPostingEffectDigest(actorId,p)){
 if(!row||row.active!==true||row.original_sale_id!==p.source.saleRef||row.branch_id!==p.source.branchId||row.actor_id!==actorId||row.policy_revision!==p.policy.policyRevision||row.effect_digest!==effect||!hex(row.verification_ref)||!hex(effect)||p.source.expectedFinanceMinor!=='0')return null;
 if(row.template_revision!==null&&(typeof row.template_revision!=='string'||!row.template_revision.trim()||row.template_revision.length>160))return null;
 return {verificationRef:row.verification_ref,...(row.template_revision===null?{}:{templateRevision:row.template_revision})};
}
/** App role SELECT only. Missing, mismatched, retired or previously consumed
 * evidence fails before effects. Original sale lock serializes the read and
 * eventual UNIQUE posting evidence insertion within the same transaction. */
export const verifyReturnPosting:VerifyReturnPosting=async(tx,a,p,digest)=>{
 if(p.source.expectedFinanceMinor!=='0'||!Buffer.isBuffer(digest)||digest.length!==32)return null;
 const effect=returnPostingEffectDigest(a.user.id,p);
 const rows=await tx('sales_returns_posting_authority').where({original_sale_id:p.source.saleRef,branch_id:p.source.branchId,actor_id:a.user.id,policy_revision:p.policy.policyRevision,effect_digest:effect,active:true}).select('verification_ref','original_sale_id','branch_id','actor_id','policy_revision','effect_digest','template_revision','active').limit(2) as Row[];
 if(rows.length!==1)return null;
 const evidence=matchReturnPostingEvidence(a.user.id,p,rows[0],effect);if(!evidence)return null;
 if(await tx('sales_returns_document').where({posting_verification_ref:evidence.verificationRef}).first('id'))return null;
 return {...evidence,payloadDigest:digest};
};
