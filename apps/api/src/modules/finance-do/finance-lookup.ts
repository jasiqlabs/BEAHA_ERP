import {parseFormatDraft,normalizeFinanceSender,normalizeFinanceDo,matchFinanceEvidence} from './finance-format.ts';
import type {Candidate,FormatDraft} from './finance-format.ts';
import {parseFinanceSourceProof} from './finance-source-proof.ts';
/** Provisional internal adapter. Only a current authorized owner may supply
 * server-verified setup; never pass HTTP input as setup or trust a From header. */
export type LookupSetup={state:'UNAVAILABLE'}|{state:'VERIFIED';providerId:string;revision:string;format:FormatDraft;sender:string;mailboxRef:string};
export type DraftReviewSetup=Omit<Extract<LookupSetup,{state:'VERIFIED'}>,'state'>&{state:'DRAFT_REVIEW'};
export type MailboxSearch={providerId:string;configurationRevision:string;mailboxRef:string;sender:string;doNumber:string;limit:20;signal:AbortSignal};
/** Transport must authenticate the envelope and bound actual retrieval bytes,
 * parse supported content inertly, and accurately indicate search completeness. */
export type FinanceMailboxTransport={search:(request:MailboxSearch)=>Promise<unknown>};
const DEADLINE_MS=15000;
const MAX_REVISION=9223372036854775807n;
function record(v:unknown):Record<string,unknown>{if(!v||typeof v!=='object'||Array.isArray(v)||![Object.prototype,null].includes(Object.getPrototypeOf(v)))throw Error('invalid source result');return v as Record<string,unknown>;}
function exact(v:unknown,keys:readonly string[]){const x=record(v);if(Object.keys(x).length!==keys.length||keys.some(k=>!Object.hasOwn(x,k)))throw Error('invalid source result');return x;}
function sourceCandidates(raw:unknown):Candidate[]|null{
 const x=exact(raw,['complete','candidates']);if(x.complete!==true)return null;
 if(!Array.isArray(x.candidates)||x.candidates.length>20)throw Error('invalid source result');
 return x.candidates.map((item:unknown)=>{const shape=record(item),proof=Object.hasOwn(shape,'sourceProof'),c=exact(shape,proof?['authenticatedSender','rows','sourceProof']:['authenticatedSender','rows']);if(typeof c.authenticatedSender!=='string'||!Array.isArray(c.rows)||c.rows.length>200)throw Error('invalid source result');
  return {authenticatedSender:c.authenticatedSender,...(proof?{sourceProof:parseFinanceSourceProof(c.sourceProof)}:{}),rows:c.rows.map((item:unknown)=>{const row=exact(item,['label','value']);if(typeof row.label!=='string'||typeof row.value!=='string'||row.label.length>120||row.value.length>256)throw Error('invalid source row');return {label:row.label,value:row.value};})};});
}
export async function lookupFinanceCandidate(setup:LookupSetup|null,requestedDo:unknown,transport:FinanceMailboxTransport,callerSignal?:AbortSignal){
 if(setup?.state!=='VERIFIED')return {status:'CONFIG_REQUIRED' as const};
 return lookupSourceCandidate(setup,requestedDo,transport,callerSignal);
}
/** Separate protected admin preview entry point; never changes eligibility. */
export async function lookupDraftFinanceCandidate(setup:DraftReviewSetup|null,requestedDo:unknown,transport:FinanceMailboxTransport,callerSignal?:AbortSignal){
 if(setup?.state!=='DRAFT_REVIEW')return {status:'CONFIG_REQUIRED' as const};
 return lookupSourceCandidate(setup,requestedDo,transport,callerSignal);
}
async function lookupSourceCandidate(setup:Extract<LookupSetup,{state:'VERIFIED'}>|DraftReviewSetup,requestedDo:unknown,transport:FinanceMailboxTransport,callerSignal?:AbortSignal){
 let format:FormatDraft,sender:string,doNumber:string,revision:string,mailboxRef:string;
 try{format=parseFormatDraft(setup.format);sender=normalizeFinanceSender(setup.sender);
  if(format.providerId!==setup.providerId||typeof setup.revision!=='string'||!/^[1-9][0-9]{0,18}$/.test(setup.revision)||BigInt(setup.revision)>MAX_REVISION||typeof setup.mailboxRef!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(setup.mailboxRef))throw Error('invalid setup');
  revision=setup.revision;mailboxRef=setup.mailboxRef;
 }catch{return {status:'CONFIG_REQUIRED' as const};}
 try{doNumber=normalizeFinanceDo(requestedDo);}catch{return {status:'UNSUPPORTED_FORMAT' as const};}
 if(callerSignal?.aborted)return {status:'LOOKUP_UNAVAILABLE' as const};
 const controller=new AbortController(),abort=()=>controller.abort();
 callerSignal?.addEventListener('abort',abort,{once:true});
 const started=performance.now(),timer=setTimeout(abort,DEADLINE_MS);
 let stop:()=>void=()=>{};
 try{
  const cancellation=new Promise<never>((_resolve,reject)=>{stop=()=>reject(Error('lookup cancelled'));controller.signal.addEventListener('abort',stop,{once:true});});
  const raw=await Promise.race([Promise.resolve().then(()=>{if(controller.signal.aborted)throw Error('lookup cancelled');return transport.search({providerId:format.providerId,configurationRevision:revision,mailboxRef,sender,doNumber,limit:20,signal:controller.signal});}),cancellation]);
  if(controller.signal.aborted||performance.now()-started>=DEADLINE_MS)return {status:'LOOKUP_UNAVAILABLE' as const};
  const candidates=sourceCandidates(raw);if(candidates===null)return {status:'LOOKUP_UNAVAILABLE' as const};
  const match=matchFinanceEvidence(format,sender,doNumber,candidates);
  if(controller.signal.aborted||performance.now()-started>=DEADLINE_MS)return {status:'LOOKUP_UNAVAILABLE' as const};
  return match.status==='MATCHED_CANDIDATE'?{...match,configurationRevision:revision}:match;
 }catch{return {status:'LOOKUP_UNAVAILABLE' as const};}
 finally{clearTimeout(timer);controller.signal.removeEventListener('abort',stop);callerSignal?.removeEventListener('abort',abort);controller.abort();}
}
