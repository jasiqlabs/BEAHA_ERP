import {normalizeFinanceSender} from './finance-format.ts';
import type {FinanceMimeSelection} from './finance-mime-document.ts';
import type {FinanceMailboxSession,ResolveFinanceMailbox} from './finance-mailbox-reader.ts';
/** Deployment-owned bindings, never accepted from cashier or master DTOs.
 * Account aliases are not URLs or credentials. A session factory must itself
 * establish account authorization and trusted sender authentication. */
export type SourceBinding={providerId:string;configurationRevision:string;mailboxRef:string;sender:string;selection:FinanceMimeSelection};
type SessionFactory=(mailboxRef:string,signal:AbortSignal)=>Promise<FinanceMailboxSession|null>;
type CurrentBinding=(providerId:string,signal:AbortSignal)=>Promise<unknown>;
const MAX_REVISION=9223372036854775807n;
const invalid=()=>new Error('Finance source configuration is unavailable.');
function record(v:unknown){if(!v||typeof v!=='object'||Array.isArray(v)||![Object.prototype,null].includes(Object.getPrototypeOf(v)))throw invalid();const x=v as Record<string,unknown>;if(Object.keys(x).length!==5||!['providerId','configurationRevision','mailboxRef','sender','selection'].every(k=>Object.hasOwn(x,k)))throw invalid();return x;}
export function parseFinanceSourceBinding(raw:unknown):SourceBinding{
 const v=record(raw);
 if(typeof v.providerId!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(v.providerId)||typeof v.configurationRevision!=='string'||!/^[1-9][0-9]{0,18}$/.test(v.configurationRevision)||BigInt(v.configurationRevision)>MAX_REVISION||typeof v.mailboxRef!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(v.mailboxRef)||v.selection!=='SINGLE_LEAF'&&v.selection!=='PDF_WITH_OPTIONAL_TEXT_BODY')throw invalid();
 let sender:string;try{sender=normalizeFinanceSender(v.sender);}catch{throw invalid();}
 return {providerId:v.providerId,configurationRevision:v.configurationRevision,mailboxRef:v.mailboxRef,sender,selection:v.selection};
}
/** Check current protected binding before opening any session and again after
 * asynchronous account authorization. The caller supplies an authoritative
 * current-revision read; no caller assertion of verification is accepted. */
export function createFinanceSourceResolver(readCurrent:CurrentBinding,openSession:SessionFactory):ResolveFinanceMailbox{
 return async request=>{
  const {providerId,configurationRevision,mailboxRef,signal}=request;
  if(signal.aborted)return null;
  try{
   const first=parseFinanceSourceBinding(await readCurrent(providerId,signal));
   if(signal.aborted||first.providerId!==providerId||first.configurationRevision!==configurationRevision||first.mailboxRef!==mailboxRef)return null;
   const session=await openSession(first.mailboxRef,signal);
   if(signal.aborted||!session||typeof session.searchPage!=='function'||typeof session.readMessage!=='function')return null;
   async function stillCurrent(){
    if(signal.aborted)throw invalid();
    const current=parseFinanceSourceBinding(await readCurrent(providerId,signal));
    if(signal.aborted||current.providerId!==first.providerId||current.configurationRevision!==first.configurationRevision||current.mailboxRef!==first.mailboxRef||current.sender!==first.sender||current.selection!==first.selection)throw invalid();
   }
   await stillCurrent();
   async function guarded<T>(call:()=>Promise<T>,callSignal:AbortSignal){
    try{if(callSignal!==signal)throw invalid();await stillCurrent();const result=await call();await stillCurrent();return result;}catch{throw invalid();}
   }
   const protectedSession:FinanceMailboxSession={searchPage:q=>guarded(()=>session.searchPage(q),q.signal),readMessage:q=>guarded(()=>session.readMessage(q),q.signal)};
   return {providerId:first.providerId,configurationRevision:first.configurationRevision,sender:first.sender,selection:first.selection,session:protectedSession};
  }catch{return null;}
 };
}
