import type {AuthorizedIdentity,IdentityAuthService,Tx} from '../identity/public.ts';
import {resolveScope} from '../locations/public.ts';
import {verifyFinanceSaleQuote} from '../sales/public.ts';
import {readFinanceEligibleProvider} from './finance-provider-service.ts';
import {parseFinanceSourceBinding} from './finance-source-binding.ts';
import {createFinanceImapSessionFactory} from './finance-imap-transport.ts';
import {decodeFinancePdf} from './finance-pdf-decoder.ts';
import {createFinanceCashierLookup} from './finance-cashier-lookup.ts';
import type {CashierLookupInput,CashierSource} from './finance-cashier-lookup.ts';
import {financeEvidenceRequestDigest,recoverFinanceDoEvidence,persistFinanceDoEvidence} from './finance-do-evidence.ts';
import {parseFinanceValidityPolicy} from './finance-document-validity.ts';
import {readApprovedFinancePolicy} from './finance-approved-policy.ts';
import {calculateFinanceReview,reconcileFinanceReviewPayments} from './finance-review-amounts.ts';
import {normalizeFinanceEvidenceFields} from './finance-verification-policy.ts';
import {parseFinanceIdentityRule,financeIdentityMappingMatches} from './finance-source-identity.ts';
import type {FinanceIdentityRule} from './finance-source-identity.ts';
const ACTIONS=['finance.do.lookup','sales.pos.view','sales.pos.quote','sales.pos.payment_record','products.pricing.view','customers.lookup'] as const;
type Env=Readonly<Record<string,string|undefined>>;
type Req={token:unknown;csrf?:unknown};
/** A concrete approved, versioned policy owner is required at composition. No
 * policy values or approval assertions may be supplied by the cashier. */
export type CashierFinancePolicyAuthority=(tx:Tx,providerId:string)=>Promise<{revision:string;validityPolicy:unknown;identityRule:unknown}|null>;
const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v);
async function currentCashierProvider(tx:Tx,target:string,env:Env,authority:CashierFinancePolicyAuthority){
   const policy=await authority(tx,target);if(!policy||typeof policy.revision!=='string'||!/^[A-Za-z0-9_-]{1,64}$/.test(policy.revision))return null;
   let validityPolicy:ReturnType<typeof parseFinanceValidityPolicy>,identityRule:FinanceIdentityRule;try{validityPolicy=parseFinanceValidityPolicy(policy.validityPolicy);identityRule=parseFinanceIdentityRule(policy.identityRule);}catch{return null;}
   const eligible=await readFinanceEligibleProvider(tx,target,env,async()=>policy.revision);if(!eligible?.sourceSetup||!eligible.format||!financeIdentityMappingMatches(identityRule,eligible.format.labels))return null;
   return {name:eligible.name,binding:parseFinanceSourceBinding({providerId:eligible.id,configurationRevision:eligible.revision,...eligible.sourceSetup}),format:eligible.format,layoutRules:eligible.layoutRules,validityPolicy,identityRule,policyRevision:policy.revision};
  }
/** Review-only owner composition; no activation, payment or sale posting. */
export class FinanceCashierService{
 private readonly auth:IdentityAuthService;private readonly env:Env;private readonly policy:CashierFinancePolicyAuthority;
 constructor(auth:IdentityAuthService,env:Env,policy:CashierFinancePolicyAuthority=readApprovedFinancePolicy){this.auth=auth;this.env=env;this.policy=policy;}
 /** Branch-authorized directory; only minimal eligible provider identities.
  * Page by immutable ID so ineligible entries cannot create an unbounded scan.
  * A page can be empty with a continuation; lookup rechecks eligibility. */
 async listEligible(req:Req,raw:unknown){
  if(!raw||typeof raw!=='object'||Array.isArray(raw)||![Object.prototype,null].includes(Object.getPrototypeOf(raw)))return {status:'INVALID_INPUT' as const};
  const x=raw as Record<string,unknown>;if(Object.keys(x).some(k=>k!=='branchId'&&k!=='after')||!uuid(x.branchId)||Object.hasOwn(x,'after')&&x.after!==null&&!uuid(x.after))return {status:'INVALID_INPUT' as const};
  const branch=x.branchId.toLowerCase(),after=typeof x.after==='string'?x.after.toLowerCase():null;
  return this.auth.authorize(req.token,{actions:ACTIONS,interactive:true},async(tx,a)=>{
   if(!ACTIONS.every(k=>a.actions.includes(k)))return {status:'LOOKUP_UNAVAILABLE' as const};
   const scope=await resolveScope(a,'finance.do.lookup',branch,'ACTIVE_WRITE',tx);if(scope.type!=='BRANCH'||scope.id!==branch)return {status:'LOOKUP_UNAVAILABLE' as const};
   let query=tx('finance_provider as p').join('finance_provider_revision as r',function(){this.on('r.provider_id','=','p.id').andOn('r.revision','=','p.current_revision');}).where('r.status','ENABLED');
   if(after)query=query.where('p.id','>',after);
   const candidates=await query.orderBy('p.id','asc').limit(51).select('p.id');
   const items:{id:string;name:string}[]=[];
   for(const candidate of candidates.slice(0,50)){
    const p=await currentCashierProvider(tx,candidate.id,this.env,this.policy);if(!p||p.binding.providerId!==candidate.id)continue;
    if(typeof p.name!=='string'||!p.name.trim()||p.name.length>100||/[\p{Cc}\p{Cf}\p{Cs}]/u.test(p.name))continue;
    items.push({id:candidate.id,name:p.name});
   }
   return {status:'AVAILABLE' as const,items,nextCursor:candidates.length>50?candidates[49]!.id:null};
  });
 }
 /** US002 internal review preparation only. Never a sale participant, public
  * route, DO reservation, receipt or payment. Browser cannot supply amounts. */
 async prepareReview(req:Req,raw:unknown){
  if(!raw||typeof raw!=='object'||Array.isArray(raw)||![Object.prototype,null].includes(Object.getPrototypeOf(raw)))return {status:'INVALID_INPUT' as const};
  const x=raw as Record<string,unknown>;if(Object.keys(x).length!==3||!['evidenceId','quoteInput','reviewedFingerprint'].every(k=>Object.hasOwn(x,k))||!uuid(x.evidenceId)||!x.quoteInput||typeof x.quoteInput!=='object'||Array.isArray(x.quoteInput)||typeof x.reviewedFingerprint!=='string'||!/^v1\.[1-9][0-9]{0,15}\.[0-9a-f]{64}$/.test(x.reviewedFingerprint))return {status:'INVALID_INPUT' as const};
  const branch=(x.quoteInput as Record<string,unknown>).branchId;if(!uuid(branch))return {status:'INVALID_INPUT' as const};
  const evidenceId=x.evidenceId.toLowerCase(),quoteInput=structuredClone(x.quoteInput),fingerprint=x.reviewedFingerprint;
  const actions=[...ACTIONS,'sales.pos.complete'];
  const stale=()=>({status:'STALE_REVIEW' as const});
  return this.auth.authorize(req.token,{actions,mutation:true,csrf:req.csrf},async(tx,a)=>{
   if(!actions.every(k=>a.actions.includes(k)))return stale();
   const scope=await resolveScope(a,'finance.do.lookup',branch.toLowerCase(),'ACTIVE_WRITE',tx);if(scope.type!=='BRANCH'||scope.id!==branch.toLowerCase())return stale();
   // Read only an immutable row belonging to the authenticated actor and branch.
   const row=await tx('finance_do_evidence').where({id:evidenceId,actor_id:a.user.id,branch_id:scope.id}).first('provider_id','provider_revision','policy_revision','customer_id','quote_digest','quote_expires_at','request_digest','do_number','fields','expires_at');
   if(!row||!uuid(row.provider_id))return stale();
   // Same provider-before-quote order as existing DO evidence lookup.
   if(!await tx('finance_provider').where({id:row.provider_id}).forShare().first('id'))return stale();
   const policy=await readApprovedFinancePolicy(tx,row.provider_id);
   if(!policy||policy.revision!==row.policy_revision)return {status:'CONFIG_REQUIRED' as const};
   const provider=await currentCashierProvider(tx,row.provider_id,this.env,async()=>policy);
   if(!provider||provider.binding.configurationRevision!==String(row.provider_revision))return stale();
   const quote=await verifyFinanceSaleQuote(tx,a,quoteInput,fingerprint,this.env);
   if(!quote||quote.branchId!==scope.id||quote.customerId!==row.customer_id)return stale();
   const expiry=new Date(row.expires_at).getTime(),quoteExpiry=new Date(row.quote_expires_at).getTime(),now=Date.now();
   if(!Number.isSafeInteger(expiry)||expiry<=now||expiry>quote.expiresAt||quoteExpiry!==quote.expiresAt||!Buffer.isBuffer(row.quote_digest)||row.quote_digest.toString('hex')!==quote.quoteDigest)return stale();
   const context={actorId:a.user.id,branchId:scope.id,customerId:quote.customerId,providerId:row.provider_id,providerRevision:provider.binding.configurationRevision,policyRevision:policy.revision,quoteDigest:quote.quoteDigest,quoteExpiresAt:quote.expiresAt};
   try{
    if(!Buffer.isBuffer(row.request_digest)||row.request_digest.toString('hex')!==financeEvidenceRequestDigest(context,row.do_number))return stale();
    const fields=normalizeFinanceEvidenceFields(row.fields,row.do_number);
    const amounts=reconcileFinanceReviewPayments(calculateFinanceReview(quote.payableMinor,fields.netDisbursement,policy),quote.proposedOrdinaryMinor);
    if(amounts.status!=='REVIEW_READY')return amounts;
    return {status:'REVIEW_READY' as const,evidenceId,expiresAt:new Date(expiry).toISOString(),providerName:provider.name,sourceFields:fields,amounts};
   }catch{return {status:'LOOKUP_UNAVAILABLE' as const};}
  });
 }
 lookup(req:Req,raw:unknown,callerSignal?:AbortSignal){
  const {token,csrf}=req,env=this.env,authority=this.policy,auth=this.auth;
  let actor:{id:string;roleId:string;policyVersion:string}|undefined;
  const sameActor=(a:AuthorizedIdentity)=>!actor||actor.id===a.user.id&&actor.roleId===a.role.id&&actor.policyVersion===a.policyVersion;
  async function snapshot(tx:Tx,a:AuthorizedIdentity,input:CashierLookupInput,signal:AbortSignal):Promise<CashierSource|null>{
   if(signal.aborted||!sameActor(a)||!ACTIONS.every(k=>a.actions.includes(k)))return null;
   const branch=(input.quoteInput as Record<string,unknown>).branchId;if(!uuid(branch))return null;
   const scope=await resolveScope(a,'finance.do.lookup',branch.toLowerCase(),'ACTIVE_WRITE',tx);if(scope.type!=='BRANCH'||scope.id!==branch.toLowerCase())return null;
   // Keep a consistent provider-before-quote order for final evidence writes.
   if(!await tx('finance_provider').where({id:input.providerId}).forShare().first('id'))return null;
   const p=await currentCashierProvider(tx,input.providerId,env,authority);if(!p||signal.aborted)return null;
   const quote=await verifyFinanceSaleQuote(tx,a,input.quoteInput,input.reviewedFingerprint,env);if(!quote||quote.branchId!==scope.id||signal.aborted)return null;
   actor={id:a.user.id,roleId:a.role.id,policyVersion:a.policyVersion};
   return {binding:p.binding,format:p.format,layoutRules:p.layoutRules,validityPolicy:p.validityPolicy,identityRule:p.identityRule,identityFacts:quote.identityFacts,context:{actorId:a.user.id,branchId:quote.branchId,customerId:quote.customerId,providerId:input.providerId,providerRevision:p.binding.configurationRevision,policyRevision:p.policyRevision,quoteDigest:quote.quoteDigest,quoteExpiresAt:quote.expiresAt}};
  }
  const samePolicy=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
  const owner={
   prepare:(input:CashierLookupInput,signal:AbortSignal)=>auth.authorize(token,{actions:ACTIONS,mutation:true,csrf},async(tx,a)=>{const source=await snapshot(tx,a,input,signal);if(!source)return null;const replay=await recoverFinanceDoEvidence(tx,source.context,input.doNumber,input.requestKey,Date.now());return {source,replay};}),
   current:(source:CashierSource,signal:AbortSignal)=>auth.authorize(token,{actions:ACTIONS,mutation:true,csrf},async(tx,a)=>{
    if(signal.aborted||!sameActor(a)||a.user.id!==source.context.actorId||!ACTIONS.every(k=>a.actions.includes(k))||source.context.quoteExpiresAt<=Date.now())return null;
    const scope=await resolveScope(a,'finance.do.lookup',source.context.branchId,'ACTIVE_WRITE',tx);if(scope.type!=='BRANCH'||scope.id!==source.context.branchId)return null;
    const p=await currentCashierProvider(tx,source.context.providerId,env,authority);return p&&p.policyRevision===source.context.policyRevision&&samePolicy(p.validityPolicy,source.validityPolicy)&&samePolicy(p.identityRule,source.identityRule)&&!signal.aborted?p.binding:null;
   }),
   record:(input:CashierLookupInput,initial:CashierSource,plan:Extract<ReturnType<typeof import('./finance-do-evidence.ts').planFinanceDoEvidence>,{status:'EVIDENCE_READY'}>,signal:AbortSignal)=>auth.authorize(token,{actions:ACTIONS,mutation:true,csrf},async(tx,a)=>{
    const fresh=await snapshot(tx,a,input,signal);if(!fresh||signal.aborted||financeEvidenceRequestDigest(fresh.context,input.doNumber)!==financeEvidenceRequestDigest(initial.context,input.doNumber)||!samePolicy(initial.validityPolicy,fresh.validityPolicy)||!samePolicy(initial.identityRule,fresh.identityRule)||!samePolicy(initial.identityFacts,fresh.identityFacts))return {status:'STALE_REVIEW' as const};
    return persistFinanceDoEvidence(tx,fresh.context,input.doNumber,input.requestKey,plan,Date.now());
   })
  };
  return createFinanceCashierLookup(owner,createFinanceImapSessionFactory(env),{decode:decodeFinancePdf})(raw,callerSignal);
 }
}
