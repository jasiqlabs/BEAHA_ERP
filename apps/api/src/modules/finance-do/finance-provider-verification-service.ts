import {assertSamePayload,changeDigest,denied,id,invalid,requireActions,requireAdminKeys,stale} from '../identity/public.ts';
import type {AuthorizedIdentity,IdentityAuthService,Tx} from '../identity/public.ts';
import {createFinanceProviderSourceReview,readFinanceDraftSnapshot} from './finance-provider-source-review.ts';
import {createFinanceProviderSourcePreview} from './finance-provider-source-preview.ts';
import {financeAccountFingerprint,financeConfigurationFingerprint,normalizeFinanceExpectedFields,verifyFinanceSourceMatch} from './finance-verification-policy.ts';
import {normalizeFinanceDo} from './finance-format.ts';
import {ApiFault} from '../../platform/http-fault.ts';
import {approvedFinancePolicyRevision} from './finance-approved-policy.ts';
const ACTIONS=['finance.providers.view','finance.providers.manage'] as const;
// Bound native/mailbox work across this API process; retain slot until work settles.
const MAX_ACTIVE_SOURCE_REVIEWS=2;let activeSourceReviews=0;
type Req={token:unknown;csrf?:unknown};
type Env=Readonly<Record<string,string|undefined>>;
type RecordRow={provider_id:string;revision:string;payload_digest:Buffer;actor_id?:string;request_key?:string};
type ProofRow={configuration_digest:Buffer;account_digest:Buffer;provider_id?:string;revision?:string};
const digestMatches=(v:unknown,expected:string)=>Buffer.isBuffer(v)&&v.length===32&&v.toString('hex')===expected;
type Preview=ReturnType<typeof createFinanceProviderSourcePreview>;
const unavailable=()=>({state:'LOOKUP_UNAVAILABLE' as const});
function manager(a:AuthorizedIdentity){requireActions(a,...ACTIONS);if(!a.role.protected)throw denied();}
function recorded(row:RecordRow){return {state:'SOURCE_REVIEW_RECORDED' as const,version:String(row.revision)};}
function prior(tx:Tx,a:AuthorizedIdentity,key:string){return tx<RecordRow>('finance_provider_source_verification').where({actor_id:a.user.id,request_key:key}).first();}
async function configured(tx:Tx,target:string,version:string){try{return await readFinanceDraftSnapshot(tx,target,version);}catch{throw new ApiFault(409,{code:'FINANCE_CONFIG_REQUIRED',message:'Refresh the provider and complete the current source setup before reviewing.'});}}
function reviewConflict(){return new ApiFault(409,{code:'FINANCE_SOURCE_REVIEW_EXISTS',message:'This provider revision already has a recorded source review. Refresh the provider before continuing.'});}
function fields(raw:unknown){if(!raw||typeof raw!=='object'||Array.isArray(raw)||![Object.prototype,null].includes(Object.getPrototypeOf(raw)))throw invalid('source','Review the representative finance document.');const x=raw as Record<string,unknown>,keys=['expectedVersion','requestKey','requestedDo','expectedFields'];if(Object.keys(x).length!==keys.length||keys.some(k=>!Object.hasOwn(x,k)))throw invalid('source','Review the representative finance document.');const version=x.expectedVersion;if(typeof version!=='string'||!/^[1-9][0-9]{0,18}$/.test(version)||BigInt(version)>9223372036854775807n)throw invalid('expectedVersion','Refresh the provider before reviewing.');try{const requestedDo=normalizeFinanceDo(x.requestedDo);return {expectedVersion:version,requestKey:id(x.requestKey,'requestKey'),requestedDo,expectedFields:normalizeFinanceExpectedFields(x.expectedFields,requestedDo)};}catch{throw invalid('source','Enter the expected DO details from the representative document.');}}
/** Protected source-review candidate. No live operation is
 * performed at bootstrap. A recorded source review never enables a lender,
 * proves collection/disbursement, or authorizes POS/financial posting. */
export class FinanceProviderVerificationService{
 private readonly preview:Preview;
 private readonly auth:IdentityAuthService;
 private readonly env:Env;
 constructor(auth:IdentityAuthService,env:Env,preview?:Preview){this.auth=auth;this.env=env;this.preview=preview??createFinanceProviderSourcePreview(createFinanceProviderSourceReview(auth,env));}
 /** Read-only current setup status. Never opens a mailbox or reveals proof metadata. */
 status(req:Req,rawTarget:unknown,rawVersion:unknown){
  const target=id(rawTarget,'providerId');if(typeof rawVersion!=='string'||!/^[1-9][0-9]{0,18}$/.test(rawVersion)||BigInt(rawVersion)>9223372036854775807n)throw invalid('expectedVersion','Refresh the provider before reviewing.');
  const version=rawVersion;
  return this.auth.authorize(req.token,{actions:ACTIONS,interactive:true},async(tx,a)=>{
   manager(a);
   const current=await tx('finance_provider').where({id:target}).first('current_revision');if(!current||String(current.current_revision)!==version)throw stale();
   let snapshot;try{snapshot=await readFinanceDraftSnapshot(tx,target,version);}catch{return {state:'CONFIG_REQUIRED' as const,version};}
   const account=financeAccountFingerprint(this.env,snapshot.binding.mailboxRef);if(!account)return {state:'CONFIG_REQUIRED' as const,version};
   const proof=await tx<ProofRow>('finance_provider_source_verification').where({provider_id:target,revision:version}).first('configuration_digest','account_digest');
   if(!proof)return {state:'REVIEW_REQUIRED' as const,version};
   if(!digestMatches(proof.configuration_digest,financeConfigurationFingerprint(snapshot))||!digestMatches(proof.account_digest,account))return {state:'REVIEW_STALE' as const,version};
   return {state:await approvedFinancePolicyRevision(tx,target)?'READY_TO_ENABLE' as const:'POLICY_REQUIRED' as const,version};
  });
 }
 async verify(req:Req,rawTarget:unknown,raw:unknown,signal?:AbortSignal){
  const target=id(rawTarget,'providerId'),input=fields(raw),{token,csrf}=req;
  const digest=changeDigest(requireAdminKeys(this.env).operation,'finance.providers.manage',target,{command:'VERIFY_SOURCE',expectedVersion:input.expectedVersion,requestedDo:input.requestedDo,expectedFields:input.expectedFields});
  if(signal?.aborted)return unavailable();
  const initial=await this.auth.authorize(token,{actions:ACTIONS,mutation:true,csrf},async(tx,a)=>{
   manager(a);const old=await prior(tx,a,input.requestKey);if(old){assertSamePayload(old.payload_digest,digest);if(old.provider_id!==target)throw stale();return {state:'REPLAY' as const,reply:recorded(old)};}
   if(await tx('finance_provider_source_verification').where({provider_id:target,revision:input.expectedVersion}).first('provider_id'))throw reviewConflict();
   const snapshot=await configured(tx,target,input.expectedVersion),account=financeAccountFingerprint(this.env,snapshot.binding.mailboxRef);
   if(!account)return {state:'UNAVAILABLE' as const};return {state:'PREPARED' as const,actorId:a.user.id,policyVersion:a.policyVersion,account,configuration:financeConfigurationFingerprint(snapshot)};
  });
  if(initial.state==='REPLAY')return initial.reply;if(initial.state!=='PREPARED'||signal?.aborted)return unavailable();
  if(activeSourceReviews>=MAX_ACTIVE_SOURCE_REVIEWS)return unavailable();
  activeSourceReviews++;
  try{
  // Actual protected retrieval happens only outside the database transaction.
  const candidate=await this.preview({token,csrf},target,input.expectedVersion,input.requestedDo,signal);
  if(signal?.aborted)return unavailable();
  if(candidate.status!=='MATCHED_CANDIDATE')return {state:candidate.status};
  const proof=verifyFinanceSourceMatch(candidate,target,input.expectedVersion,input.expectedFields);
  if(!proof||!/^[1-9][0-9]{0,9}$/.test(proof.messageRef)||!/^[1-9][0-9]{0,9}:[1-9][0-9]{0,9}$/.test(proof.sourceRevision)||!proof.sourceRevision.endsWith(':'+proof.messageRef))return {state:'SAMPLE_MISMATCH' as const};
  return await this.auth.authorize(token,{actions:ACTIONS,mutation:true,exclusive:true,csrf},async(tx,a)=>{
   manager(a);if(a.user.id!==initial.actorId||a.policyVersion!==initial.policyVersion)throw stale();
   await tx.raw('SELECT pg_advisory_xact_lock(hashtextextended(?,0))',['finance|source-review|'+a.user.id+'|'+input.requestKey]);
   const old=await prior(tx,a,input.requestKey);if(old){assertSamePayload(old.payload_digest,digest);if(old.provider_id!==target)throw stale();return recorded(old);}
   if(!await tx('finance_provider').where({id:target,current_revision:input.expectedVersion}).forUpdate().first('id'))throw stale();
   const snapshot=await configured(tx,target,input.expectedVersion);
   if(financeConfigurationFingerprint(snapshot)!==initial.configuration||financeAccountFingerprint(this.env,snapshot.binding.mailboxRef)!==initial.account)throw stale();
   if(signal?.aborted)return unavailable();
   if(await tx('finance_provider_source_verification').where({provider_id:target,revision:input.expectedVersion}).first('provider_id'))throw reviewConflict();
   const row={provider_id:target,revision:input.expectedVersion,actor_id:a.user.id,request_key:input.requestKey,payload_digest:digest,configuration_digest:Buffer.from(initial.configuration,'hex'),account_digest:Buffer.from(initial.account,'hex'),message_ref:proof.messageRef,source_revision:proof.sourceRevision,document_digest:Buffer.from(proof.documentDigest,'hex')};
   await tx('finance_provider_source_verification').insert(row);return recorded(row);
  });
  }finally{activeSourceReviews--;}
 }
 operation(req:Req,rawTarget:unknown,rawKey:unknown){const target=id(rawTarget,'providerId'),key=id(rawKey,'requestKey');return this.auth.authorize(req.token,{actions:ACTIONS,interactive:true},async(tx,a)=>{manager(a);const row=await prior(tx,a,key);return row?.provider_id===target?recorded(row):{state:'UNKNOWN' as const};});}
}
