import {operationDiagnostic} from '../../platform/request-observability.ts';
import {normalizeFinanceSender,normalizeFinanceDo} from './finance-format.ts';
import {selectFinanceMimeDocument} from './finance-mime-document.ts';
import type {FinanceMimeSelection,FinanceMimeDocument} from './finance-mime-document.ts';
import type {MailboxSearch} from './finance-lookup.ts';
import {createFinanceSourceProof} from './finance-source-proof.ts';
import type {FinanceSourceProof} from './finance-source-proof.ts';
/** Vendor adapters must authorize the actual read-only account and establish
 * sender authenticity independently of caller-controlled mail headers. These
 * are protected server capabilities, not HTTP DTOs or provider credentials. */
export type FinanceMailboxSession={searchPage:(q:{sender:string;doNumber:string;limit:number;cursor:string|null;signal:AbortSignal})=>Promise<unknown>;readMessage:(q:{messageId:string;revision:string;maxBytes:number;signal:AbortSignal})=>Promise<unknown>};
export type FinanceMailboxAccess={providerId:string;configurationRevision:string;sender:string;selection:FinanceMimeSelection;session:FinanceMailboxSession};
export type ResolveFinanceMailbox=(binding:{mailboxRef:string;providerId:string;configurationRevision:string;signal:AbortSignal})=>Promise<FinanceMailboxAccess|null>;
const MAX_MESSAGES=20,MAX_PAGES=4,MAX_TOTAL=10*1024*1024;
function unavailable():never{throw Error('Finance mailbox is unavailable.');}
function record(v:unknown,keys:readonly string[]){if(!v||typeof v!=='object'||Array.isArray(v)||![Object.prototype,null].includes(Object.getPrototypeOf(v)))return unavailable();const x=v as Record<string,unknown>;if(Object.keys(x).length!==keys.length||keys.some(k=>!Object.hasOwn(x,k)))return unavailable();return x;}
function opaque(v:unknown,max=512){if(typeof v!=='string'||!v.length||v.length>max||/[\s\p{Cc}\p{Cf}\p{Cs}]/u.test(v))return unavailable();return v;}
function check(signal:AbortSignal){if(signal.aborted)unavailable();}
function envelope(v:unknown){const e=record(v,['messageId','revision','authentication','authenticatedSender']);const messageId=opaque(e.messageId),revision=opaque(e.revision);if(e.authentication==='REJECTED'&&e.authenticatedSender===null)return {messageId,revision,sender:null};if(e.authentication!=='AUTHENTICATED')return unavailable();return {messageId,revision,sender:normalizeFinanceSender(e.authenticatedSender)};}
function partsBytes(parts:unknown,budget:number){if(!Array.isArray(parts)||parts.length<1||parts.length>2)return unavailable();let bytes=0;for(const p of parts){const part=record(p,['mediaType','bytes']);if(!Buffer.isBuffer(part.bytes))return unavailable();bytes+=part.bytes.length;if(bytes>budget)return unavailable();}return bytes;}
/** Compose complete, bounded search with document selection. No provider I/O
 * after cancellation, no read of a rejected/wrong sender, no truncated search
 * reported as no match. An adapter must also bound bytes before returning. */
export function createFinanceMailboxReader(resolve:ResolveFinanceMailbox,includeProvenance=false){
 return {async read(request:MailboxSearch){
  try{
   const {mailboxRef,sender,doNumber,signal,providerId,configurationRevision}=request;check(signal);
   if(request.limit!==MAX_MESSAGES||!/^[A-Za-z0-9_-]{1,128}$/.test(mailboxRef)||normalizeFinanceSender(sender)!==sender||normalizeFinanceDo(doNumber)!==doNumber)return unavailable();
   const access=await resolve({mailboxRef,providerId,configurationRevision,signal});check(signal);
   if(!access||access.providerId!==providerId||access.configurationRevision!==configurationRevision||normalizeFinanceSender(access.sender)!==sender||!['SINGLE_LEAF','PDF_WITH_OPTIONAL_TEXT_BODY'].includes(access.selection))return unavailable();
   const {session,selection}=access;
   const ids=new Set<string>(),cursors=new Set<string>();const candidates:Array<{messageId:string;revision:string;sender:string}>=[];
   let cursor:string|null=null,complete=false;
   for(let page=0;page<MAX_PAGES;page++){
    check(signal);const remaining=MAX_MESSAGES-ids.size;if(remaining<=0)return unavailable();
    const raw=await session.searchPage({sender,doNumber,limit:remaining,cursor,signal});check(signal);
    const result=record(raw,['messages','nextCursor']);
    if(!Array.isArray(result.messages)||result.messages.length>remaining)return unavailable();
    for(const item of result.messages){const e=envelope(item);if(ids.has(e.messageId))return unavailable();ids.add(e.messageId);if(e.sender===sender)candidates.push({...e,sender});}
    if(result.nextCursor===null){complete=true;break;}
    cursor=opaque(result.nextCursor,2048);if(cursors.has(cursor)||result.messages.length===0)return unavailable();cursors.add(cursor);
   }
   if(!complete)return unavailable();
   const messages:Array<{authentication:'AUTHENTICATED';authenticatedSender:string;document:FinanceMimeDocument;sourceProof?:FinanceSourceProof}>=[];let budget=MAX_TOTAL;
   for(const e of candidates){
    check(signal);if(budget<=0)return unavailable();const raw=await session.readMessage({messageId:e.messageId,revision:e.revision,maxBytes:budget,signal});check(signal);
    const result=record(raw,['envelope','parts']),current=envelope(result.envelope);
    if(current.messageId!==e.messageId||current.revision!==e.revision||current.sender!==sender)return unavailable();
    budget-=partsBytes(result.parts,budget);
    const document=selectFinanceMimeDocument(result.parts,signal,selection);
    messages.push({authentication:'AUTHENTICATED',authenticatedSender:sender,document,...(includeProvenance?{sourceProof:createFinanceSourceProof(e.messageId,e.revision,document)}:{})});
   }
   check(signal);return {complete:true,messages};
  }catch(error){operationDiagnostic('warn','FINANCE_MAILBOX_UNAVAILABLE',error);return unavailable();}
 }};
}
