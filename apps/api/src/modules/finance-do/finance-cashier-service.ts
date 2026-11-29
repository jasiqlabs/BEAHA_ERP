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
import {parseFinanceIdentityRule,financeIdentityMappingMatches} from './finance-source-identity.ts';
import type {FinanceIdentityRule} from './finance-source-identity.ts';
const ACTIONS=['finance.do.lookup','sales.pos.view','sales.pos.quote','sales.pos.payment_record','products.pricing.view','customers.lookup'] as const;
type Env=Readonly<Record<string,string|undefined>>;
type Req={token:unknown;csrf?:unknown};
/** A concrete approved, versioned policy owner is required at composition. No
 * policy values or approval assertions may be supplied by the cashier. */
export type CashierFinancePolicyAuthority=(tx:Tx,providerId:string)=>Promise<{revision:string;validityPolicy:unknown;identityRule:unknown}|null>;
const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v);
/** Unregistered owner composition; no activation, payment or sale posting. */
export class FinanceCashierService{
 private readonly auth:IdentityAuthService;private readonly env:Env;private readonly policy:CashierFinancePolicyAuthority;
 constructor(auth:IdentityAuthService,env:Env,policy:CashierFinancePolicyAuthority=readApprovedFinancePolicy){this.auth=auth;this.env=env;this.policy=policy;}
 lookup(req:Req,raw:unknown,callerSignal?:AbortSignal){
  const {token,csrf}=req,env=this.env,authority=this.policy,auth=this.auth;
  let actor:{id:string;roleId:string;policyVersion:string}|undefined;
  const sameActor=(a:AuthorizedIdentity)=>!actor||actor.id===a.user.id&&actor.roleId===a.role.id&&actor.policyVersion===a.policyVersion;
  async function provider(tx:Tx,target:string){
   const policy=await authority(tx,target);if(!policy||typeof policy.revision!=='string'||!/^[A-Za-z0-9_-]{1,64}$/.test(policy.revision))return null;
   let validityPolicy:ReturnType<typeof parseFinanceValidityPolicy>,identityRule:FinanceIdentityRule;try{validityPolicy=parseFinanceValidityPolicy(policy.validityPolicy);identityRule=parseFinanceIdentityRule(policy.identityRule);}catch{return null;}
   const eligible=await readFinanceEligibleProvider(tx,target,env,async()=>policy.revision);if(!eligible?.sourceSetup||!eligible.format||!financeIdentityMappingMatches(identityRule,eligible.format.labels))return null;
   return {binding:parseFinanceSourceBinding({providerId:eligible.id,configurationRevision:eligible.revision,...eligible.sourceSetup}),format:eligible.format,layoutRules:eligible.layoutRules,validityPolicy,identityRule,policyRevision:policy.revision};
  }
  async function snapshot(tx:Tx,a:AuthorizedIdentity,input:CashierLookupInput,signal:AbortSignal):Promise<CashierSource|null>{
   if(signal.aborted||!sameActor(a)||!ACTIONS.every(k=>a.actions.includes(k)))return null;
   const branch=(input.quoteInput as Record<string,unknown>).branchId;if(!uuid(branch))return null;
   const scope=await resolveScope(a,'finance.do.lookup',branch.toLowerCase(),'ACTIVE_WRITE',tx);if(scope.type!=='BRANCH'||scope.id!==branch.toLowerCase())return null;
   // Keep a consistent provider-before-quote order for final evidence writes.
   if(!await tx('finance_provider').where({id:input.providerId}).forShare().first('id'))return null;
   const p=await provider(tx,input.providerId);if(!p||signal.aborted)return null;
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
    const p=await provider(tx,source.context.providerId);return p&&p.policyRevision===source.context.policyRevision&&samePolicy(p.validityPolicy,source.validityPolicy)&&samePolicy(p.identityRule,source.identityRule)&&!signal.aborted?p.binding:null;
   }),
   record:(input:CashierLookupInput,initial:CashierSource,plan:Extract<ReturnType<typeof import('./finance-do-evidence.ts').planFinanceDoEvidence>,{status:'EVIDENCE_READY'}>,signal:AbortSignal)=>auth.authorize(token,{actions:ACTIONS,mutation:true,csrf},async(tx,a)=>{
    const fresh=await snapshot(tx,a,input,signal);if(!fresh||signal.aborted||financeEvidenceRequestDigest(fresh.context,input.doNumber)!==financeEvidenceRequestDigest(initial.context,input.doNumber)||!samePolicy(initial.validityPolicy,fresh.validityPolicy)||!samePolicy(initial.identityRule,fresh.identityRule)||!samePolicy(initial.identityFacts,fresh.identityFacts))return {status:'STALE_REVIEW' as const};
    return persistFinanceDoEvidence(tx,fresh.context,input.doNumber,input.requestKey,plan,Date.now());
   })
  };
  return createFinanceCashierLookup(owner,createFinanceImapSessionFactory(env),{decode:decodeFinancePdf})(raw,callerSignal);
 }
}
