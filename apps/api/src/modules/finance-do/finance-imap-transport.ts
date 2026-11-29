import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {normalizeFinanceDo} from './finance-format.ts';
import {parseFinanceSourceDraft} from './finance-source-draft.ts';
import type {FinanceMailboxSession} from './finance-mailbox-reader.ts';

type Env=Readonly<Record<string,string|undefined>>;
type Account={host:string;username:string;folder:string;authMode:'XOAUTH2'|'APP_PASSWORD';authservId:string;trustedIngress:true;searchMode:'SENDER_ONLY'|'DO_IN_SEARCHABLE_TEXT';secretEnv:string};
type WorkerRequest={account:Omit<Account,'secretEnv'>;secret:string;sender:string;doNumber:string;limit:number};
type Runner=(request:WorkerRequest,signal:AbortSignal)=>Promise<unknown>;
const MAX_DOCS=10*1024*1024,MAX_OUTPUT=14*1024*1024,MAX_MESSAGES=20;
const invalid=()=>new Error('Finance mailbox is unavailable.');
function exact(raw:unknown,keys:readonly string[]){if(!raw||typeof raw!=='object'||Array.isArray(raw)||![Object.prototype,null].includes(Object.getPrototypeOf(raw)))throw invalid();const x=raw as Record<string,unknown>;if(Object.keys(x).length!==keys.length||keys.some(k=>!Object.hasOwn(x,k)))throw invalid();return x;}
function domain(raw:unknown):raw is string{return typeof raw==='string'&&raw.length<=253&&raw.includes('.')&&raw.split('.').every(p=>/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(p));}
function safeText(raw:unknown,max:number,spaces=false):raw is string{return typeof raw==='string'&&raw.length>0&&raw.length<=max&&(spaces?/^[\x20-\x7e]+$/:/^[\x21-\x7e]+$/).test(raw);}
function account(raw:unknown):Account{
 const a=exact(raw,['host','username','folder','authMode','authservId','trustedIngress','searchMode','secretEnv']);
 if(!domain(a.host)||!domain(a.authservId)||!safeText(a.username,254)||typeof a.folder!=='string'||!/^[A-Za-z0-9 _./-]{1,128}$/.test(a.folder)||a.authMode!=='XOAUTH2'&&a.authMode!=='APP_PASSWORD'||a.trustedIngress!==true||a.searchMode!=='SENDER_ONLY'&&a.searchMode!=='DO_IN_SEARCHABLE_TEXT'||typeof a.secretEnv!=='string'||!/^FINANCE_IMAP_SECRET_[A-Z0-9_]{1,60}$/.test(a.secretEnv))throw invalid();
 return {host:a.host,username:a.username,folder:a.folder,authMode:a.authMode,authservId:a.authservId,trustedIngress:true,searchMode:a.searchMode,secretEnv:a.secretEnv};
}
/** One explicit deployment allowlist. No mailbox host or credential comes from the UI. */
export function parseFinanceImapAccounts(raw:unknown):ReadonlyMap<string,Account>{
 if(raw===undefined||raw==='')return new Map();
 if(typeof raw!=='string'||Buffer.byteLength(raw)>32768)throw invalid();
 let obj:unknown;try{obj=JSON.parse(raw);}catch{throw invalid();}
 if(!obj||typeof obj!=='object'||Array.isArray(obj)||Object.getPrototypeOf(obj)!==Object.prototype)throw invalid();
 const entries=Object.entries(obj);if(entries.length>32)throw invalid();
 const out=new Map<string,Account>();for(const [alias,value] of entries){if(!/^[A-Za-z0-9_-]{1,128}$/.test(alias))throw invalid();out.set(alias,account(value));}return out;
}
/** Fixed short-lived stdlib IMAP child. The outer lookup owns cancellation;
 * child deadline also bounds a stalled TLS/IMAP operation. No credentials in
 * arguments, inherited environment, stdout diagnostics or application logs. */
export async function runFinanceImapWorker(request:WorkerRequest,signal:AbortSignal):Promise<unknown>{
 if(signal.aborted)throw invalid();
 const input=Buffer.from(JSON.stringify(request),'utf8');if(input.length>32768){input.fill(0);throw invalid();}
 return new Promise((resolve,reject)=>{
  const chunks:Buffer[]=[];let size=0,done=false;
  const child=spawn('/usr/bin/python3',['-I','-B',fileURLToPath(new URL('../../../runtime/finance-imap.py',import.meta.url))],{cwd:'/',env:{LANG:'C.UTF-8',LC_ALL:'C.UTF-8'},stdio:['pipe','pipe','pipe'],shell:false});
  const stop=(result?:unknown,success=false)=>{if(done)return;done=true;clearTimeout(timer);signal.removeEventListener('abort',abort);for(const b of chunks)b.fill(0);input.fill(0);if(!success){child.kill('SIGKILL');child.stdin.destroy();child.stdout.destroy();child.stderr.destroy();reject(invalid());}else resolve(result);};
  const abort=()=>stop(),timer=setTimeout(abort,12000);
  child.on('error',abort);child.stdin.on('error',abort);child.stdout.on('error',abort);child.stderr.on('error',abort);
  child.stderr.on('data',(chunk:Buffer)=>{chunk.fill(0);abort();});
  child.stdout.on('data',(chunk:Buffer)=>{if(done){chunk.fill(0);return;}size+=chunk.length;if(size>MAX_OUTPUT){chunk.fill(0);abort();return;}chunks.push(chunk);});
  child.on('close',code=>{if(done)return;if(code!==0||signal.aborted){abort();return;}let body:Buffer|undefined;try{body=Buffer.concat(chunks);const value=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(body));stop(value,true);}catch{abort();}finally{body?.fill(0);}});
  signal.addEventListener('abort',abort,{once:true});if(signal.aborted){abort();return;}child.stdin.end(input);
 });
}
type Part={mediaType:'application/pdf'|'text/plain';bytes:Buffer};
type Envelope={messageId:string;revision:string;authentication:'AUTHENTICATED'|'REJECTED';authenticatedSender:string|null};
function decodeParts(raw:unknown,budget:number):{parts:Part[];bytes:number}{
 if(!Array.isArray(raw)||raw.length<1||raw.length>2)throw invalid();const parts:Part[]=[];let total=0;
 for(const entry of raw){const p=exact(entry,['mediaType','base64']);if(p.mediaType!=='application/pdf'&&p.mediaType!=='text/plain'||typeof p.base64!=='string')throw invalid();const cap=p.mediaType==='application/pdf'?5*1024*1024:256*1024;if(p.base64.length>Math.ceil(Math.min(cap,budget-total)/3)*4||p.base64.length%4!==0||!/^[A-Za-z0-9+/]*={0,2}$/.test(p.base64))throw invalid();const bytes=Buffer.from(p.base64,'base64');if(bytes.length<1||bytes.length>cap||bytes.toString('base64')!==p.base64)throw invalid();total+=bytes.length;if(total>budget)throw invalid();parts.push({mediaType:p.mediaType,bytes});}
 return {parts,bytes:total};
}
/** Concrete IMAP session implementation. One bounded provider search loads a
 * snapshot of immutable UIDVALIDITY+UID messages; readMessage serves only
 * matching cached documents from that snapshot, never a wider mailbox read. */
export function createFinanceImapSessionFactory(env:Env,run:Runner=runFinanceImapWorker){
 return async(mailboxRef:string,signal:AbortSignal):Promise<FinanceMailboxSession|null>=>{
  try{
   if(signal.aborted)return null;const cfg=parseFinanceImapAccounts(env.FINANCE_IMAP_ACCOUNTS_JSON).get(mailboxRef);if(!cfg)return null;
   const {secretEnv,...connection}=cfg;const secret=Object.hasOwn(env,secretEnv)?env[secretEnv]:undefined;if(!safeText(secret,4096,true))return null;
   let searched=false;const cache=new Map<string,{envelope:Envelope;parts:Part[];bytes:number}>();
   const assertSignal=(s:AbortSignal)=>{if(s!==signal||signal.aborted)throw invalid();};
   signal.addEventListener('abort',()=>{for(const x of cache.values())for(const p of x.parts)p.bytes.fill(0);cache.clear();},{once:true});
   return {
    async searchPage(q){try{
     assertSignal(q.signal);if(searched||q.cursor!==null||!Number.isInteger(q.limit)||q.limit<1||q.limit>MAX_MESSAGES||normalizeFinanceDo(q.doNumber)!==q.doNumber||parseFinanceSourceDraft({mailboxRef,sender:q.sender,selection:'SINGLE_LEAF'}).sender!==q.sender)throw invalid();searched=true;
     const raw=exact(await run({account:connection,secret,sender:q.sender,doNumber:q.doNumber,limit:q.limit},signal),['messages']);assertSignal(q.signal);
     if(!Array.isArray(raw.messages)||raw.messages.length>q.limit)throw invalid();const ids=new Set<string>(),messages:Envelope[]=[];let remaining=MAX_DOCS;
     for(const value of raw.messages){const row=exact(value,['messageId','revision','authentication','authenticatedSender','parts']);if(typeof row.messageId!=='string'||!/^[1-9][0-9]{0,9}$/.test(row.messageId)||typeof row.revision!=='string'||!/^[1-9][0-9]{0,9}:[1-9][0-9]{0,9}$/.test(row.revision)||!row.revision.endsWith(':'+row.messageId)||ids.has(row.messageId))throw invalid();ids.add(row.messageId);
      if(row.authentication==='REJECTED'&&row.authenticatedSender===null&&Array.isArray(row.parts)&&row.parts.length===0){messages.push({messageId:row.messageId,revision:row.revision,authentication:'REJECTED',authenticatedSender:null});continue;}
      if(row.authentication!=='AUTHENTICATED'||row.authenticatedSender!==q.sender)throw invalid();const envelope:Envelope={messageId:row.messageId,revision:row.revision,authentication:'AUTHENTICATED',authenticatedSender:q.sender};const {parts,bytes}=decodeParts(row.parts,remaining);remaining-=bytes;cache.set(row.messageId,{envelope,parts,bytes});messages.push(envelope);
     }
     return {messages,nextCursor:null};
    }catch{for(const x of cache.values())for(const p of x.parts)p.bytes.fill(0);cache.clear();throw invalid();}},
    async readMessage(q){try{assertSignal(q.signal);if(!searched||!Number.isInteger(q.maxBytes)||q.maxBytes<1||q.maxBytes>MAX_DOCS)throw invalid();const value=cache.get(q.messageId);if(!value||value.envelope.revision!==q.revision||value.bytes>q.maxBytes)throw invalid();cache.delete(q.messageId);return {envelope:value.envelope,parts:value.parts};}catch{throw invalid();}}
   };
  }catch{return null;}
 };
}
