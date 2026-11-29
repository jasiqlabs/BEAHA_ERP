import type {Provider} from './finance-provider-policy.ts';
import {parseFormatDraft} from './finance-format.ts';
import {normalizeFinanceLayoutRules} from './finance-layout-text.ts';
import {parseFinanceSourceBinding} from './finance-source-binding.ts';
import {parseFinanceSourceDraft} from './finance-source-draft.ts';
import {financeAccountFingerprint,financeConfigurationFingerprint} from './finance-verification-policy.ts';

type Env=Readonly<Record<string,string|undefined>>;
export type ReviewRecord={provider_id:string;revision:string;configuration_digest:Buffer;account_digest:Buffer};
export type ActivationRecord={reviewedRevision:string;policyRevision:string};
const maxRevision=9223372036854775807n;
function revision(v:unknown):v is string{return typeof v==='string'&&/^[1-9][0-9]{0,18}$/.test(v)&&BigInt(v)<=maxRevision;}
function policyRevision(v:unknown):v is string{return typeof v==='string'&&/^[A-Za-z0-9_-]{1,64}$/.test(v);}
function digestMatches(value:unknown,expected:string|null){return !!expected&&Buffer.isBuffer(value)&&value.length===32&&value.toString('hex')===expected;}
/** Current immutable source review and deployment account must agree. The
 * financial policy revision is supplied only by a protected policy owner,
 * never by a request DTO, source document or an unverified preview. */
function sourceMatches(p:Provider,review:ReviewRecord|null,reviewedRevision:string,env:Env){
 try{
  if(!review||review.provider_id!==p.id||String(review.revision)!==reviewedRevision||!p.format||p.format.providerId!==p.id||!p.sourceSetup)return false;
  const binding=parseFinanceSourceBinding({providerId:p.id,configurationRevision:reviewedRevision,...parseFinanceSourceDraft(p.sourceSetup)}),format=parseFormatDraft(p.format),layoutRules=normalizeFinanceLayoutRules(format,p.layoutRules);
  return digestMatches(review.configuration_digest,financeConfigurationFingerprint({binding,format,layoutRules}))&&digestMatches(review.account_digest,financeAccountFingerprint(env,binding.mailboxRef));
 }catch{return false;}
}
/** Internal transition plan only, not a public command or persisted proof.
 * The owner must lock the current provider and persist the next immutable
 * revision with an audit and FK to the exact reviewed revision atomically. */
export function planFinanceProviderActivation(p:Provider,expectedVersion:string,review:ReviewRecord|null,env:Env,approvedPolicy:unknown){
 if(!revision(p.revision)||p.revision!==expectedVersion||BigInt(p.revision)>=maxRevision||!['DRAFT','DISABLED'].includes(p.status)||p.verifiedRevision!==null||p.autoEmailEnabled!==false||!policyRevision(approvedPolicy)||!sourceMatches(p,review,p.revision,env))return null;
 const next=(BigInt(p.revision)+1n).toString();
 return {provider:{...p,revision:next,status:'ENABLED' as const,verifiedRevision:next,autoEmailEnabled:false},activation:{reviewedRevision:p.revision,policyRevision:approvedPolicy}};
}
/** Re-evaluate at every protected selector/read/completion boundary; do not
 * equate ENABLED storage status with current eligibility after revocation. */
export function financeProviderEligible(p:Provider,activation:ActivationRecord|null,review:ReviewRecord|null,env:Env,approvedPolicy:unknown):boolean{
 if(p.status!=='ENABLED'||!revision(p.revision)||p.verifiedRevision!==p.revision||!activation||!revision(activation.reviewedRevision)||BigInt(activation.reviewedRevision)+1n!==BigInt(p.revision)||!policyRevision(approvedPolicy)||activation.policyRevision!==approvedPolicy)return false;
 return sourceMatches(p,review,activation.reviewedRevision,env);
}

import type {Tx} from '../identity/public.ts';
/** Only the server-side finance-policy owner resolves the approved policy
 * under the same transaction. Absence of that owner is CONFIG_REQUIRED. */
export type FinancePolicyAuthority=(tx:Tx,providerId:string)=>Promise<string|null>;
async function readReview(tx:Tx,providerId:string,reviewedRevision:string):Promise<ReviewRecord|null>{
 const row=await tx<ReviewRecord>('finance_provider_source_verification').where({provider_id:providerId,revision:reviewedRevision}).first('provider_id','revision','configuration_digest','account_digest');
 return row??null;
}
/** Caller holds the current provider row lock and protected manage authority. */
export async function prepareFinanceProviderActivation(tx:Tx,p:Provider,expectedVersion:string,env:Env,authority?:FinancePolicyAuthority){
 if(!authority||p.revision!==expectedVersion||!['DRAFT','DISABLED'].includes(p.status)||!revision(p.revision))return null;
 const proof=await readReview(tx,p.id,p.revision);if(!sourceMatches(p,proof,p.revision,env))return null;
 return planFinanceProviderActivation(p,expectedVersion,proof,env,await authority(tx,p.id));
}
/** Caller reads the current revision and has already enforced actor/branch
 * authorization. Recheck on each protected use, not just during enablement. */
export async function readFinanceProviderEligibility(tx:Tx,p:Provider,activation:ActivationRecord|null,env:Env,authority?:FinancePolicyAuthority){
 if(!authority||p.status!=='ENABLED'||!activation||!revision(activation.reviewedRevision))return false;
 const proof=await readReview(tx,p.id,activation.reviewedRevision);if(!sourceMatches(p,proof,activation.reviewedRevision,env))return false;
 return financeProviderEligible(p,activation,proof,env,await authority(tx,p.id));
}
