import {createHash} from 'node:crypto';
import {parseFinanceValidityPolicy} from './finance-document-validity.ts';
import {parseFinanceIdentityRule,financeIdentityMappingMatches} from './finance-source-identity.ts';
import type {FinanceIdentityRule} from './finance-source-identity.ts';
import type {Tx} from '../identity/public.ts';
/** Protected deployment evidence, not admin-supplied approval flags. These
 * finite technical variants are not lender defaults or evidence of settlement. */
export type ApprovedFinancePolicy={revision:string;identityRule:FinanceIdentityRule;validityPolicy:ReturnType<typeof parseFinanceValidityPolicy>;netPaiseRule:'EXACT_PAISE'|'HALF_UP_PAISE';allocationRule:'EXPECTED_NET_ACTUAL_DP';receiptRule:'SEPARATE_FINANCE_ALLOCATION_AND_ACTUAL_COLLECTION'};
const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(v);
const digest=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{64}$/.test(v);
const unavailable=()=>new Error('The verified finance policy is unavailable.');
function record(v:unknown){if(!v||typeof v!=='object'||Array.isArray(v)||![Object.prototype,null].includes(Object.getPrototypeOf(v)))throw unavailable();return v as Record<string,unknown>;}
/** Hash exact canonical supported rules and the protected approval reference.
 * A rule change must create a new policy and re-review the provider. */
export function financePolicyRevision(providerId:unknown,verificationRef:unknown,validity:unknown,netPaiseRule:unknown,allocationRule:unknown,receiptRule:unknown,identityRule:unknown):string{
 if(!uuid(providerId)||!digest(verificationRef)||netPaiseRule!=='EXACT_PAISE'&&netPaiseRule!=='HALF_UP_PAISE'||allocationRule!=='EXPECTED_NET_ACTUAL_DP'||receiptRule!=='SEPARATE_FINANCE_ALLOCATION_AND_ACTUAL_COLLECTION')throw unavailable();
 return createHash('sha256').update(JSON.stringify(['BE14_VERIFIED_POLICY_V1',providerId,verificationRef,parseFinanceValidityPolicy(validity),netPaiseRule,allocationRule,receiptRule,parseFinanceIdentityRule(identityRule)])).digest('hex');
}
export function parseApprovedFinancePolicy(raw:unknown,providerId:string):ApprovedFinancePolicy|null{
 try{
  const r=record(raw),keys=['provider_id','policy_revision','verification_ref','validity_rule','net_paise_rule','allocation_rule','receipt_rule','identity_rule','active'];
  if(Object.keys(r).length!==keys.length||keys.some(k=>!Object.hasOwn(r,k))||r.provider_id!==providerId||r.active!==true||!digest(r.policy_revision))return null;
  const revision=financePolicyRevision(r.provider_id,r.verification_ref,r.validity_rule,r.net_paise_rule,r.allocation_rule,r.receipt_rule,r.identity_rule);if(revision!==r.policy_revision)return null;
  return {revision,identityRule:parseFinanceIdentityRule(r.identity_rule),validityPolicy:parseFinanceValidityPolicy(r.validity_rule),netPaiseRule:r.net_paise_rule as ApprovedFinancePolicy['netPaiseRule'],allocationRule:'EXPECTED_NET_ACTUAL_DP',receiptRule:'SEPARATE_FINANCE_ALLOCATION_AND_ACTUAL_COLLECTION'};
 }catch{return null;}
}
/** Only the protected read-only policy table provides current approval. The
 * caller already holds the authoritative identity guard in this transaction. */
export async function readApprovedFinancePolicy(tx:Tx,providerId:string):Promise<ApprovedFinancePolicy|null>{
 if(!uuid(providerId))return null;
 const row=await tx('finance_verified_policy').where({provider_id:providerId,active:true}).first('provider_id','policy_revision','verification_ref','validity_rule','net_paise_rule','allocation_rule','receipt_rule','identity_rule','active');
 return parseApprovedFinancePolicy(row,providerId);
}
export async function approvedFinancePolicyRevision(tx:Tx,providerId:string):Promise<string|null>{
 const policy=await readApprovedFinancePolicy(tx,providerId);if(!policy)return null;
 const row=await tx('finance_provider as p').join('finance_provider_revision as r',function(){this.on('r.provider_id','=','p.id').andOn('r.revision','=','p.current_revision');}).where('p.id',providerId).first('r.format_labels');
 return row?.format_labels&&financeIdentityMappingMatches(policy.identityRule,row.format_labels)?policy.revision:null;
}
