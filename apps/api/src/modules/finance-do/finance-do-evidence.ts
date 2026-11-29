import {createHash,randomUUID} from 'node:crypto';
import {normalizeFinanceDo} from './finance-format.ts';
import {normalizeFinanceExpectedFields,verifyFinanceSourceMatch,financeEvidenceFields,normalizeFinanceEvidenceFields} from './finance-verification-policy.ts';
import {evaluateFinanceDocumentValidity} from './finance-document-validity.ts';
import {verifyFinanceSourceIdentity} from './finance-source-identity.ts';
import type {FinanceIdentityFacts} from './finance-source-identity.ts';
import type {Tx} from '../identity/public.ts';
/** Internal owner context, constructed only after current actor, branch, customer,
 * signed quote and provider/policy verification. Never deserialize from a DTO. */
export type FinanceEvidenceContext={actorId:string;branchId:string;customerId:string;providerId:string;providerRevision:string;policyRevision:string;quoteDigest:string;quoteExpiresAt:number};
const uuid=(x:unknown):x is string=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(x);
const revision=(x:unknown)=>typeof x==='string'&&/^[1-9][0-9]{0,18}$/.test(x)&&BigInt(x)<=9223372036854775807n;
const digest=(x:unknown):x is string=>typeof x==='string'&&/^[0-9a-f]{64}$/.test(x);
function validContext(c:FinanceEvidenceContext){return [c.actorId,c.branchId,c.customerId,c.providerId].every(uuid)&&revision(c.providerRevision)&&/^[A-Za-z0-9_-]{1,64}$/.test(c.policyRevision)&&digest(c.quoteDigest)&&Number.isSafeInteger(c.quoteExpiresAt);}
export function financeEvidenceRequestDigest(c:FinanceEvidenceContext,requestedDo:unknown){
 if(!validContext(c))throw new Error('Finance review context is unavailable.');
 return createHash('sha256').update(JSON.stringify(['BE14_DO_EVIDENCE_V1',c.actorId,c.branchId,c.customerId,c.providerId,c.providerRevision,c.policyRevision,c.quoteDigest,c.quoteExpiresAt,normalizeFinanceDo(requestedDo)])).digest('hex');
}
/** A match is not payment approval or DO consumption. No receipt, sale or stock write. */
export function planFinanceDoEvidence(c:FinanceEvidenceContext,requestedDo:unknown,matched:unknown,validityPolicy:unknown,now:number,identityRule:unknown,identityFacts:FinanceIdentityFacts){
 if(!validContext(c))return {status:'CONTEXT_REQUIRED' as const};
 if(!matched||typeof matched!=='object')return {status:'UNSUPPORTED_FORMAT' as const};
 const m=matched as Record<string,unknown>;
 try{
  const fields=normalizeFinanceExpectedFields(m.fields,requestedDo),proof=verifyFinanceSourceMatch(m,c.providerId,c.providerRevision,fields);
  if(!proof||!/^([1-9][0-9]{0,9})$/.test(proof.messageRef)||Number(proof.messageRef)>4294967295||!/^([1-9][0-9]{0,9}):([1-9][0-9]{0,9})$/.test(proof.sourceRevision)||proof.sourceRevision.split(':')[1]!==proof.messageRef||Number(proof.sourceRevision.split(':')[0])>4294967295)return {status:'UNSUPPORTED_FORMAT' as const};
  if(!verifyFinanceSourceIdentity(identityRule,identityFacts,fields))return {status:'IDENTITY_MISMATCH' as const};
  const validity=evaluateFinanceDocumentValidity(validityPolicy,fields,now,c.quoteExpiresAt);if(validity.status!=='VALID')return validity;
  return {status:'EVIDENCE_READY' as const,context:{...c},requestDigest:financeEvidenceRequestDigest(c,requestedDo),fields:financeEvidenceFields(fields),proof,expiresAt:validity.expiresAt,sourceExpiresAt:validity.sourceExpiresAt};
 }catch{return {status:'UNSUPPORTED_FORMAT' as const};}
}
type Plan=Extract<ReturnType<typeof planFinanceDoEvidence>,{status:'EVIDENCE_READY'}>;
/** In the final owner transaction, after reauthorization, quote and eligibility
 * revalidation. Idempotency is actor-local; a new request may review the same
 * DO but cannot consume it. Actual DO consumption belongs to sale completion. */
export async function persistFinanceDoEvidence(tx:Tx,c:FinanceEvidenceContext,requestedDo:unknown,requestKey:string,plan:Plan,now:number){
 if(!uuid(requestKey)||!validContext(c)||plan.status!=='EVIDENCE_READY'||plan.requestDigest!==financeEvidenceRequestDigest(c,requestedDo)||plan.requestDigest!==financeEvidenceRequestDigest(plan.context,requestedDo)||!Number.isSafeInteger(now)||now<0||c.quoteExpiresAt<=now||plan.expiresAt<=now||plan.expiresAt>c.quoteExpiresAt)return {status:'STALE_REVIEW' as const};
 const recovered=await recoverFinanceDoEvidence(tx,c,requestedDo,requestKey,now);if(recovered)return recovered;
 const id=randomUUID();
 await tx('finance_do_evidence').insert({id,actor_id:c.actorId,branch_id:c.branchId,customer_id:c.customerId,provider_id:c.providerId,provider_revision:c.providerRevision,policy_revision:c.policyRevision,quote_digest:Buffer.from(c.quoteDigest,'hex'),quote_expires_at:new Date(c.quoteExpiresAt),request_key:requestKey,request_digest:Buffer.from(plan.requestDigest,'hex'),do_number:plan.fields.doNumber,fields:JSON.stringify(plan.fields),message_ref:plan.proof.messageRef,source_revision:plan.proof.sourceRevision,document_digest:Buffer.from(plan.proof.documentDigest,'hex'),expires_at:new Date(plan.expiresAt),source_expires_at:plan.sourceExpiresAt===null?null:new Date(plan.sourceExpiresAt)});
 return {status:'EVIDENCE_RECORDED' as const,evidenceId:id,expiresAt:new Date(plan.expiresAt).toISOString(),fields:plan.fields};
}

/** Recover a current logical request before opening a mailbox session. The caller
 * must first revalidate current actor, branch, customer, quote and eligibility. */
export async function recoverFinanceDoEvidence(tx:Tx,c:FinanceEvidenceContext,requestedDo:unknown,requestKey:string,now:number){
 if(!uuid(requestKey)||!validContext(c)||!Number.isSafeInteger(now)||now<0||c.quoteExpiresAt<=now)return {status:'STALE_REVIEW' as const};
 const expected=financeEvidenceRequestDigest(c,requestedDo);
 await tx.raw('SELECT pg_advisory_xact_lock(hashtextextended(?,0))',[`finance-do-evidence:${c.actorId}:${requestKey}`]);
 const prior=await tx('finance_do_evidence').where({actor_id:c.actorId,request_key:requestKey}).first('id','request_digest','expires_at','fields');
 if(!prior)return null;
 if(!Buffer.isBuffer(prior.request_digest)||prior.request_digest.toString('hex')!==expected)return {status:'REQUEST_CONFLICT' as const};
 const expiry=new Date(prior.expires_at).getTime();if(!Number.isSafeInteger(expiry)||expiry<=now||expiry>c.quoteExpiresAt)return {status:'STALE_REVIEW' as const};
 try{return {status:'EVIDENCE_RECORDED' as const,evidenceId:prior.id,expiresAt:new Date(expiry).toISOString(),fields:normalizeFinanceEvidenceFields(prior.fields,requestedDo)};}catch{return {status:'LOOKUP_UNAVAILABLE' as const};}
}
