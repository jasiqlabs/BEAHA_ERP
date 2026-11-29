import type {IdentityAuthService,Tx} from '../identity/public.ts';
import {parseFormatDraft} from './finance-format.ts';
import type {FormatDraft} from './finance-format.ts';
import {normalizeFinanceLayoutRules} from './finance-layout-text.ts';
import type {LayoutRules} from './finance-layout-text.ts';
import {createFinanceSourceResolver,parseFinanceSourceBinding} from './finance-source-binding.ts';
import type {SourceBinding} from './finance-source-binding.ts';
import {parseFinanceSourceDraft} from './finance-source-draft.ts';
import {createFinanceMailboxReader} from './finance-mailbox-reader.ts';
import type {FinanceMailboxSession} from './finance-mailbox-reader.ts';
import {createFinanceImapSessionFactory} from './finance-imap-transport.ts';
import type {MailboxSearch} from './finance-lookup.ts';

const ACTIONS=['finance.providers.view','finance.providers.manage'] as const;
const unavailable=()=>new Error('The finance provider setup is unavailable.');
const same=(a:SourceBinding,b:SourceBinding)=>a.providerId===b.providerId&&a.configurationRevision===b.configurationRevision&&a.mailboxRef===b.mailboxRef&&a.sender===b.sender&&a.selection===b.selection;
type Snapshot={binding:SourceBinding;format:FormatDraft;layoutRules:LayoutRules};
type Req={token:unknown;csrf:unknown};
type Env=Readonly<Record<string,string|undefined>>;
type SessionFactory=(mailboxRef:string,signal:AbortSignal)=>Promise<FinanceMailboxSession|null>;
/** Read only the current immutable revision. This path prepares an admin
 * verification candidate, never an enabled/verified cashier configuration. */
export async function readFinanceDraftSnapshot(tx:Tx,target:string,expected:string):Promise<Snapshot>{
 const row=await tx('finance_provider as p').join('finance_provider_revision as r',function(){this.on('r.provider_id','=','p.id').andOn('r.revision','=','p.current_revision');}).where('p.id',target).where('p.current_revision',expected).whereIn('r.status',['DRAFT','DISABLED']).first('p.id','p.current_revision','r.status','r.format_labels','r.layout_rules','r.source_setup');
 if(!row||row.id!==target||String(row.current_revision)!==expected||!['DRAFT','DISABLED'].includes(row.status))throw unavailable();
 const binding=parseFinanceSourceBinding({providerId:row.id,configurationRevision:String(row.current_revision),...parseFinanceSourceDraft(row.source_setup)});
 const format=parseFormatDraft({providerId:binding.providerId,labels:row.format_labels});
 return {binding,format,layoutRules:normalizeFinanceLayoutRules(format,row.layout_rules)};
}
/** Internal, unregistered draft verification preparation. No external I/O
 * inside authorize's DB transaction. Re-authorize the same protected manager
 * and re-read current revision on each source resolver check. No raw HTTP
 * route, verification claim, enablement, evidence write or cashier access. */
export function createFinanceProviderSourceReview(auth:Pick<IdentityAuthService,'authorize'>,env:Env,openSession:SessionFactory=createFinanceImapSessionFactory(env)){
 return async(req:Req,target:string,expected:string,signal:AbortSignal)=>{
  if(signal.aborted||typeof target!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(target)||typeof expected!=='string'||!/^[1-9][0-9]{0,18}$/.test(expected)||BigInt(expected)>9223372036854775807n)throw unavailable();
  // Capture identity request fields before any await; caller mutations cannot
  // swap the session or CSRF token mid-lookup.
  const {token,csrf}=req;
  let actorId:string|undefined,policyVersion:string|undefined;
  const current=async()=>{
   if(signal.aborted)throw unavailable();
   const value=await auth.authorize(token,{actions:ACTIONS,mutation:true,csrf},async(tx,a)=>{
    if(!a.role.protected||!ACTIONS.every(k=>a.actions.includes(k)))throw unavailable();
    if(actorId!==undefined&&(actorId!==a.user.id||policyVersion!==a.policyVersion))throw unavailable();
    return {snapshot:await readFinanceDraftSnapshot(tx,target,expected),actorId:a.user.id,policyVersion:a.policyVersion};
   });
   if(signal.aborted)throw unavailable();
   actorId=value.actorId;policyVersion=value.policyVersion;return value.snapshot;
  };
  const initial=await current();
  const reader=createFinanceMailboxReader(createFinanceSourceResolver(async(providerId,inner)=>{
   if(providerId!==target||inner.aborted||signal.aborted)throw unavailable();
   const fresh=await current();if(inner.aborted||!same(initial.binding,fresh.binding))throw unavailable();return fresh.binding;
  },openSession),true);
  let used=false;
  return {state:'DRAFT_REVIEW' as const,configuration:structuredClone(initial),reader:{async read(q:MailboxSearch){
   if(used||signal.aborted||q.signal.aborted||q.providerId!==target||q.configurationRevision!==expected||q.mailboxRef!==initial.binding.mailboxRef||q.sender!==initial.binding.sender)throw unavailable();
   used=true;
   const abort=()=>controller.abort(),controller=new AbortController();signal.addEventListener('abort',abort,{once:true});q.signal.addEventListener('abort',abort,{once:true});
   try{if(signal.aborted||q.signal.aborted)throw unavailable();const result=await reader.read({...q,signal:controller.signal});if(controller.signal.aborted)throw unavailable();return result;}
   finally{signal.removeEventListener('abort',abort);q.signal.removeEventListener('abort',abort);controller.abort();}
  }},assertCurrent:async()=>{const fresh=await current();if(!same(initial.binding,fresh.binding))throw unavailable();}};
 };
}
