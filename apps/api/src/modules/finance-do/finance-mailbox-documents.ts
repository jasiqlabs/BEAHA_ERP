import {lookupFinanceCandidate,lookupDraftFinanceCandidate} from './finance-lookup.ts';
import type {LookupSetup,DraftReviewSetup,MailboxSearch} from './finance-lookup.ts';
import {normalizeFinanceSender,parseFormatDraft} from './finance-format.ts';
import {extractFinanceLayoutRows,normalizeFinanceLayoutRules} from './finance-layout-text.ts';
import {parseFinanceSourceProof,financeDocumentDigest} from './finance-source-proof.ts';
import type {FinanceSourceProof} from './finance-source-proof.ts';
/** Server-owned capabilities only. The reader must authenticate the envelope,
 * authorize the configured account, bound retrieval and select one supported
 * MIME document before returning. Never construct these from an HTTP body. */
export type AuthorizedMailboxReader={read:(request:MailboxSearch)=>Promise<unknown>};
/** PDF parsing must execute in an isolated, resource-bounded runtime. */
export type IsolatedPdfDecoder={decode:(pdf:Buffer,signal:AbortSignal)=>Promise<string>};
const MAX_TOTAL=10*1024*1024,MAX_PDF=5*1024*1024,MAX_TEXT=256*1024;
function fail():never{throw Error('Finance source unavailable.');}
function exact(raw:unknown,keys:string[]):Record<string,unknown>{if(!raw||typeof raw!=='object'||Array.isArray(raw)||![Object.prototype,null].includes(Object.getPrototypeOf(raw)))return fail();const x=raw as Record<string,unknown>;if(Object.keys(x).length!==keys.length||keys.some(k=>!Object.hasOwn(x,k)))return fail();return x;}
function checkedText(v:unknown):string{if(typeof v!=='string'||v.length>MAX_TEXT||Buffer.byteLength(v,'utf8')>MAX_TEXT)return fail();return v;}
function checkedPdf(v:unknown):Buffer{if(!Buffer.isBuffer(v)||v.length<8||v.length>MAX_PDF||v.subarray(0,5).toString('ascii')!=='%PDF-')return fail();return Buffer.from(v);}
/** Does not authenticate a provider or mark evidence verified. A matched
 * candidate cannot be used to post a sale. No actual reader is configured here. */
export async function lookupFinanceDocuments(setup:LookupSetup|null,rawRules:unknown,requestedDo:unknown,reader:AuthorizedMailboxReader,decoder:IsolatedPdfDecoder,signal?:AbortSignal){
 if(setup?.state!=='VERIFIED')return {status:'CONFIG_REQUIRED' as const};
 return readFinanceDocuments(setup,rawRules,requestedDo,reader,decoder,signal);
}
/** Unregistered admin verification candidate: the ordinary lookup never accepts drafts. */
export async function previewDraftFinanceDocuments(setup:DraftReviewSetup|null,rawRules:unknown,requestedDo:unknown,reader:AuthorizedMailboxReader,decoder:IsolatedPdfDecoder,signal?:AbortSignal){
 if(setup?.state!=='DRAFT_REVIEW')return {status:'CONFIG_REQUIRED' as const};
 return readFinanceDocuments(setup,rawRules,requestedDo,reader,decoder,signal);
}
async function readFinanceDocuments(setup:Extract<LookupSetup,{state:'VERIFIED'}>|DraftReviewSetup,rawRules:unknown,requestedDo:unknown,reader:AuthorizedMailboxReader,decoder:IsolatedPdfDecoder,signal?:AbortSignal){
 let rules:ReturnType<typeof normalizeFinanceLayoutRules>,snapshot:typeof setup;
 try{const format=parseFormatDraft(setup.format);rules=normalizeFinanceLayoutRules(format,rawRules);snapshot={...setup,format};}catch{return {status:'CONFIG_REQUIRED' as const};}
 const transport={async search(request:MailboxSearch){
  const response=exact(await reader.read(request),['complete','messages']);
  if(request.signal.aborted||response.complete!==true||!Array.isArray(response.messages)||response.messages.length>request.limit)return fail();
  const pending:Array<{sender:string;kind:'LAYOUT_TEXT'|'PDF';content:string|Buffer;sourceProof?:FinanceSourceProof}>=[];let total=0;
  for(const raw of response.messages){
   if(request.signal.aborted)return fail();
   // Rejected envelopes contain no sender or content. Any other malformed
   // result fails closed, including an unknown authentication status.
   if(raw&&typeof raw==='object'&&(raw as Record<string,unknown>).authentication==='REJECTED'){exact(raw,['authentication']);continue;}
   const hasProof=!!raw&&typeof raw==='object'&&Object.hasOwn(raw,'sourceProof');
   const m=exact(raw,hasProof?['authentication','authenticatedSender','document','sourceProof']:['authentication','authenticatedSender','document']);if(m.authentication!=='AUTHENTICATED')return fail();
   const sender=normalizeFinanceSender(m.authenticatedSender);if(sender!==request.sender)continue;
   const d=exact(m.document,['kind','content']),sourceProof=hasProof?parseFinanceSourceProof(m.sourceProof):undefined;
   if(snapshot.state==='DRAFT_REVIEW'&&!sourceProof)return fail();
   if(d.kind==='LAYOUT_TEXT'){const content=checkedText(d.content);total+=Buffer.byteLength(content,'utf8');if(sourceProof&&financeDocumentDigest({kind:d.kind,content})!==sourceProof.documentDigest)return fail();pending.push({sender,kind:d.kind,content,...(sourceProof?{sourceProof}:{})});}
   else if(d.kind==='PDF'){const content=checkedPdf(d.content);total+=content.length;if(sourceProof&&financeDocumentDigest({kind:d.kind,content})!==sourceProof.documentDigest)return fail();pending.push({sender,kind:d.kind,content,...(sourceProof?{sourceProof}:{})});}
   else return fail();
   if(total>MAX_TOTAL)return fail();
  }
  const candidates=[];
  for(const m of pending){
   if(request.signal.aborted)return fail();
   const source=m.kind==='PDF'?checkedText(await decoder.decode(m.content as Buffer,request.signal)):m.content as string;
   if(request.signal.aborted)return fail();
   // Do not silently skip malformed documents from the configured sender.
   candidates.push({authenticatedSender:m.sender,rows:extractFinanceLayoutRows(snapshot.format,rules,source),...(m.sourceProof?{sourceProof:m.sourceProof}:{})});
  }
  return {complete:true,candidates};
 }};
 return snapshot.state==='DRAFT_REVIEW'?lookupDraftFinanceCandidate(snapshot,requestedDo,transport,signal):lookupFinanceCandidate(snapshot,requestedDo,transport,signal);
}
