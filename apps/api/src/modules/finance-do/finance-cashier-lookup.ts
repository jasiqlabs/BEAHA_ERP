import {normalizeFinanceDo} from './finance-format.ts';
import {createFinanceSourceResolver} from './finance-source-binding.ts';
import type {SourceBinding} from './finance-source-binding.ts';
import {createFinanceMailboxReader} from './finance-mailbox-reader.ts';
import type {FinanceMailboxSession} from './finance-mailbox-reader.ts';
import {lookupFinanceDocuments} from './finance-mailbox-documents.ts';
import type {IsolatedPdfDecoder} from './finance-mailbox-documents.ts';
import type {FormatDraft} from './finance-format.ts';
import type {LayoutRules} from './finance-layout-text.ts';
import {financeEvidenceRequestDigest,planFinanceDoEvidence,persistFinanceDoEvidence,recoverFinanceDoEvidence} from './finance-do-evidence.ts';
import {financeIdentityMappingMatches} from './finance-source-identity.ts';
import type {FinanceIdentityRule,FinanceIdentityFacts} from './finance-source-identity.ts';
import type {FinanceEvidenceContext} from './finance-do-evidence.ts';
export type CashierLookupInput={providerId:string;doNumber:string;requestKey:string;quoteInput:unknown;reviewedFingerprint:string};
export type CashierSource={context:FinanceEvidenceContext;binding:SourceBinding;format:FormatDraft;layoutRules:LayoutRules;validityPolicy:unknown;identityRule:FinanceIdentityRule;identityFacts:FinanceIdentityFacts};
type Plan=Extract<ReturnType<typeof planFinanceDoEvidence>,{status:'EVIDENCE_READY'}>;
type Recovery=Awaited<ReturnType<typeof recoverFinanceDoEvidence>>;
/** All three capabilities are supplied by the authenticated owner, never an HTTP request. */
export type CashierLookupOwner={prepare:(input:CashierLookupInput,signal:AbortSignal)=>Promise<{source:CashierSource;replay:Recovery}|null>;current:(source:CashierSource,signal:AbortSignal)=>Promise<SourceBinding|null>;record:(input:CashierLookupInput,source:CashierSource,plan:Plan,signal:AbortSignal)=>Promise<Awaited<ReturnType<typeof persistFinanceDoEvidence>>>};
const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(v);
const unavailable=()=>({status:'LOOKUP_UNAVAILABLE' as const});
export function parseCashierLookupInput(raw:unknown):CashierLookupInput{
 if(!raw||typeof raw!=='object'||Array.isArray(raw)||![Object.prototype,null].includes(Object.getPrototypeOf(raw)))throw Error('Review the lender, DO number and bill.');
 const x=raw as Record<string,unknown>,keys=['providerId','doNumber','requestKey','quoteInput','reviewedFingerprint'];
 if(Object.keys(x).length!==keys.length||keys.some(k=>!Object.hasOwn(x,k))||!uuid(x.providerId)||!uuid(x.requestKey)||typeof x.reviewedFingerprint!=='string'||!/^v1\.[1-9][0-9]{0,15}\.[0-9a-f]{64}$/.test(x.reviewedFingerprint)||!x.quoteInput||typeof x.quoteInput!=='object'||Array.isArray(x.quoteInput))throw Error('Review the lender, DO number and bill.');
 return {providerId:x.providerId,requestKey:x.requestKey,doNumber:normalizeFinanceDo(x.doNumber),reviewedFingerprint:x.reviewedFingerprint,quoteInput:structuredClone(x.quoteInput)};
}
let active=0;const MAX_ACTIVE=2,activeKeys=new Set<string>();
/** One bounded lookup, no transaction around mailbox I/O. Return only durable
 * evidence or safe failure; preserve actor-local request key for recovery. */
export function createFinanceCashierLookup(owner:CashierLookupOwner,open:(alias:string,signal:AbortSignal)=>Promise<FinanceMailboxSession|null>,decoder:IsolatedPdfDecoder){
 return async(raw:unknown,callerSignal?:AbortSignal)=>{
  let input:CashierLookupInput;try{input=parseCashierLookupInput(raw);}catch{return {status:'INVALID_INPUT' as const};}
  if(callerSignal?.aborted||active>=MAX_ACTIVE)return unavailable();
  active++;const controller=new AbortController(),signal=controller.signal,abort=()=>controller.abort(),timer=setTimeout(abort,15000);
  callerSignal?.addEventListener('abort',abort,{once:true});let key:string|undefined,stop=()=>{};
  // Keep capacity until the actual work settles, not just until the response times out.
  const work=async()=>{
   try{
    if(signal.aborted)return unavailable();const prepared=await owner.prepare(input,signal);
    if(signal.aborted)return unavailable();if(!prepared)return {status:'CONFIG_REQUIRED' as const};
    const {source,replay}=prepared,c=source.context,b=source.binding;
    if(c.providerId!==input.providerId||b.providerId!==input.providerId||b.configurationRevision!==c.providerRevision||source.format.providerId!==input.providerId||!financeIdentityMappingMatches(source.identityRule,source.format.labels))return unavailable();
    financeEvidenceRequestDigest(c,input.doNumber);
    if(replay)return replay;
    const logicalKey=c.actorId+':'+input.requestKey;if(activeKeys.has(logicalKey))return {status:'LOOKUP_PENDING' as const};key=logicalKey;activeKeys.add(key);
    const reader=createFinanceMailboxReader(createFinanceSourceResolver(async(id,s)=>{
     if(id!==b.providerId||signal.aborted||s.aborted)return null;const fresh=await owner.current(source,s);
     return fresh&&fresh.providerId===b.providerId&&fresh.configurationRevision===b.configurationRevision&&fresh.mailboxRef===b.mailboxRef&&fresh.sender===b.sender&&fresh.selection===b.selection?fresh:null;
    },open),true);
    const candidate=await lookupFinanceDocuments({state:'VERIFIED',providerId:b.providerId,revision:b.configurationRevision,format:source.format,sender:b.sender,mailboxRef:b.mailboxRef},source.layoutRules,input.doNumber,reader,decoder,signal);
    if(signal.aborted)return unavailable();if(candidate.status!=='MATCHED_CANDIDATE')return candidate;
    const plan=planFinanceDoEvidence(c,input.doNumber,candidate,source.validityPolicy,Date.now(),source.identityRule,source.identityFacts);if(plan.status!=='EVIDENCE_READY')return plan;
    return await owner.record(input,source,plan,signal);
   }finally{if(key)activeKeys.delete(key);active--;}
  };
  try{
   const cancelled=new Promise<never>((_,reject)=>{stop=()=>reject(Error('Finance lookup cancelled.'));signal.addEventListener('abort',stop,{once:true});});
   if(callerSignal?.aborted)abort();const result=await Promise.race([work(),cancelled]);return signal.aborted?unavailable():result;
  }catch{return unavailable();}finally{clearTimeout(timer);signal.removeEventListener('abort',stop);callerSignal?.removeEventListener('abort',abort);abort();}
 };
}
