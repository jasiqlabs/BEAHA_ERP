import {noteWorkspaceChange} from '../../platform/workspace-changes.ts';
import {randomUUID} from 'node:crypto';
import type {AuthorizedIdentity,Tx} from '../identity/public.ts';
import {absent,denied,id,invalid,requireActions,requireAdminKeys,changeDigest,assertSamePayload,pageInput,cursorBinding,decodeCursor,encodeCursor,searchText,prefixPattern,queryActive,stale,nextVersion,actorLabels} from '../identity/public.ts';
import {journalBranch,journalBranches} from '../locations/public.ts';
import {accountCreate,accountEdit,validateAccountStatusChange,journalCreate,journalEdit,journalDate,journalTotals,journalPost,postingTotals} from './journal-input.ts';
import type {JournalLineInput} from './journal-input.ts';
import {ApiFault} from '../../platform/http-fault.ts';

type Action='journals.accounts.create'|'journals.accounts.edit'|'journals.accounts.change_status'|'journals.create'|'journals.edit'|'journals.post';
type Op={actor_id:string;action_key:Action;request_key:string;branch_id:string|null;digest:Buffer;result_kind:'ACCOUNT'|'JOURNAL';result_ref:string;result_version:string;additional_edit:boolean};
type Account={id:string;code:string;code_key:string;name:string;active:boolean;version:string};
type Journal={id:string;branch_id:string;branch_name:string;branch_active:boolean;reference_date:string;narration:string;state:'DRAFT'|'POSTED';number:string|null;version:string;correction_of:string|null;debit_minor:string;credit_minor:string};
const actions:readonly Action[]=['journals.accounts.create','journals.accounts.edit','journals.accounts.change_status','journals.create','journals.edit','journals.post'];
const accountAction=(a:Action)=>a.startsWith('journals.accounts.');
const receipt=(ref:string,version:string)=>({state:'CONFIRMED' as const,resultRef:ref,resultVersion:String(version)});
async function lockKey(tx:Tx,a:AuthorizedIdentity,action:Action,key:string){await tx.raw('SELECT pg_advisory_xact_lock(hashtextextended(?,0))',['journals|'+a.user.id+'|'+action+'|'+key]);}
async function operation(tx:Tx,a:AuthorizedIdentity,action:Action,key:string){return tx<Op>('journals_operation').where({actor_id:a.user.id,action_key:action,request_key:key}).first();}
async function replay(tx:Tx,a:AuthorizedIdentity,o:Op){
 if(accountAction(o.action_key)){requireActions(a,'journals.accounts.view',o.action_key);if(o.additional_edit)requireActions(a,'journals.accounts.edit');}
 else{requireActions(a,'journals.view',o.action_key);if(o.action_key!=='journals.post')requireActions(a,'journals.accounts.lookup');if(!o.branch_id)throw denied();await journalBranch(tx,a,o.action_key as 'journals.create'|'journals.edit'|'journals.post',o.branch_id);const row=await tx('journals_document').where({id:o.result_ref,branch_id:o.branch_id}).first('correction_of');if(!row)throw absent();if(row.correction_of)requireActions(a,'journals.correct');}
 return receipt(o.result_ref,o.result_version);
}
async function record(tx:Tx,a:AuthorizedIdentity,action:Action,key:string,branch:string|null,ref:string,version:string,digest:Buffer,fields:string[],additionalEdit=false){
 const kind=accountAction(action)?'ACCOUNT':'JOURNAL';
 await tx('journals_audit').insert({id:randomUUID(),actor_id:a.user.id,branch_id:branch,action,target_kind:kind,target_ref:ref,version,request_key:key,redacted_changes:JSON.stringify({fields,policyVersion:a.policyVersion})});
 await tx('journals_operation').insert({actor_id:a.user.id,action_key:action,request_key:key,branch_id:branch,digest,result_kind:kind,result_ref:ref,result_version:version,additional_edit:additionalEdit});
 noteWorkspaceChange(tx,branch,branch===null?'accounts':'journal');
 return receipt(ref,version);
}
export async function journalOperation(tx:Tx,a:AuthorizedIdentity,key:unknown,raw:unknown){
 const {q}=pageInput(raw,['action']);if(Object.keys(q).length!==1||!actions.includes(q.action as Action))throw invalid('action','Choose the original journal action.');
 const action=q.action as Action;
 requireActions(a,accountAction(action)?'journals.accounts.view':'journals.view',action);
 const o=await operation(tx,a,action,id(key,'requestKey'));if(!o)throw absent();return replay(tx,a,o);
}
function accountView(a:AuthorizedIdentity,r:Account){return {id:r.id,code:r.code,name:r.name,active:r.active,version:String(r.version),allowedActions:['journals.accounts.view','journals.accounts.edit','journals.accounts.change_status'].filter(k=>a.actions.includes(k))};}
export async function accounts(tx:Tx,a:AuthorizedIdentity,raw:unknown){
 requireActions(a,'journals.accounts.view');const {q,limit,cursor}=pageInput(raw,['search','active']),search=searchText(q.search),active=queryActive(q.active),key=requireAdminKeys(process.env).cursor,binding=cursorBinding(key,a,'journals-accounts',{search,active,limit}),anchor=decodeCursor(key,binding,cursor);
 const query=tx<Account>('journals_account').select('id','code','name','active','version','code_key');
 if(active!==undefined)query.where('active',active);
 if(search)query.where(function(){this.whereRaw("code_key LIKE lower(?) ESCAPE '!'",[prefixPattern(search)]).orWhereRaw("name_key LIKE lower(?) ESCAPE '!'",[prefixPattern(search)]);});
 if(anchor)query.whereRaw('(code_key,id)>(?,?::uuid)',anchor);
 const rows=await query.orderBy('code_key').orderBy('id').limit(limit+1) as (Account&{code_key:string})[],page=rows.slice(0,limit),last=page.at(-1);
 return {items:page.map(r=>accountView(a,r)),nextCursor:rows.length>limit&&last?encodeCursor(key,binding,[last.code_key,last.id]):null};
}
export async function accountDetail(tx:Tx,a:AuthorizedIdentity,target:unknown){requireActions(a,'journals.accounts.view');const r=await tx<Account>('journals_account').where({id:id(target,'accountId')}).first();if(!r)throw absent();return accountView(a,r);}
function duplicate(){return new ApiFault(409,{code:'ACCOUNT_EXISTS',message:'An account with this code or name already exists.'});}
export async function saveAccount(tx:Tx,a:AuthorizedIdentity,target:unknown,raw:unknown){
 const create=target===null,x=create?accountCreate(raw):accountEdit(raw),ref=create?null:id(target,'accountId');
 const status='active'in x,labels='code'in x||'name'in x,action:Action=create?'journals.accounts.create':status?'journals.accounts.change_status':'journals.accounts.edit';
 requireActions(a,'journals.accounts.view',action);if(!create&&status&&labels)requireActions(a,'journals.accounts.edit');
 const digest=changeDigest(requireAdminKeys(process.env).operation,action,ref,x);await lockKey(tx,a,action,x.requestKey);const old=await operation(tx,a,action,x.requestKey);
 if(old){const result=await replay(tx,a,old);assertSamePayload(old.digest,digest);return result;}
 if(create){
  const data=x as ReturnType<typeof accountCreate>,newId=randomUUID();
  const inserted=await tx('journals_account').insert({id:newId,code:data.code,name:data.name}).onConflict().ignore().returning('id');
  if(!inserted.length)throw duplicate();
  return record(tx,a,action,x.requestKey,null,newId,'1',digest,['code','name']);
 }
 const data=x as ReturnType<typeof accountEdit>,row=await tx<Account>('journals_account').where({id:ref!}).forUpdate().first();if(!row)throw absent();
 if(String(row.version)!==data.expectedVersion)throw stale();
 validateAccountStatusChange(row.active,data.active);
 const version=nextVersion(String(row.version)),changes={...(data.code!==undefined?{code:data.code}:{}),...(data.name!==undefined?{name:data.name}:{}),...(data.active!==undefined?{active:data.active}:{})};
 // Unique indexes arbitrate concurrent creates and renames; convert only the expected uniqueness violation.
 try{await tx('journals_account').where({id:ref!}).update({...changes,version,updated_at:tx.raw('clock_timestamp()')});}
 catch(e){if((e as {code?:string}).code==='23505')throw duplicate();throw e;}
 return record(tx,a,action,x.requestKey,null,ref!,version,digest,Object.keys(changes),status&&labels);
}
export async function branchOptions(tx:Tx,a:AuthorizedIdentity,raw:unknown){
 const {q}=pageInput(raw,['action','search']);const action=q.action??'journals.view';if(action!=='journals.view'&&action!=='journals.create')throw invalid('action','Choose a journal branch filter.');if(q.limit!==undefined||q.cursor!==undefined)throw invalid('request','Search for an assigned branch.');
 const search=searchText(q.search),query=journalBranches(tx,a,action,action==='journals.create');
 if(search)query.whereRaw("lower(l.name) LIKE lower(?) ESCAPE '!'",[prefixPattern(search)]);
 return {items:await query.orderBy('l.name').orderBy('l.id').limit(50)};
}
export async function accountOptions(tx:Tx,a:AuthorizedIdentity,raw:unknown){
 const {q}=pageInput(raw,['branchId','action','search']);if(q.limit!==undefined||q.cursor!==undefined)throw invalid('request','Search for an active account.');
 const action=q.action;if(action!=='journals.create'&&action!=='journals.edit')throw denied();requireActions(a,'journals.view',action,'journals.accounts.lookup');
 const branch=id(q.branchId,'branchId');await journalBranch(tx,a,action,branch,true);
 const search=searchText(q.search),query=tx('journals_account').where({active:true}).select('id','code','name');
 if(search)query.where(function(){this.whereRaw("code_key LIKE lower(?) ESCAPE '!'",[prefixPattern(search)]).orWhereRaw("name_key LIKE lower(?) ESCAPE '!'",[prefixPattern(search)]);});
 return {items:await query.orderBy('code_key').orderBy('id').limit(50)};
}
function directory(tx:Tx,a:AuthorizedIdentity){return tx('journals_document as j').join(journalBranches(tx,a,'journals.view').as('b'),'b.id','j.branch_id');}
function columns(tx:Tx){
 return ['j.id','j.branch_id','b.name as branch_name','b.active as branch_active','j.narration','j.state','j.number','j.version','j.correction_of',tx.raw("to_char(j.reference_date,'YYYY-MM-DD') AS reference_date"),tx.raw("(SELECT coalesce(sum(l.debit_minor),0)::text FROM journals_line l WHERE l.journal_id=j.id) AS debit_minor"),tx.raw("(SELECT coalesce(sum(l.credit_minor),0)::text FROM journals_line l WHERE l.journal_id=j.id) AS credit_minor")];
}
function journalView(a:AuthorizedIdentity,r:Journal){
 const debit=BigInt(r.debit_minor),credit=BigInt(r.credit_minor),canChange=!r.correction_of||a.actions.includes('journals.correct');
 return {id:r.id,branchId:r.branch_id,branchName:r.branch_name,referenceDate:r.reference_date,state:r.state,...(r.number?{numberDisplay:'JV-'+r.number}:{}),debitMinor:String(debit),creditMinor:String(credit),differenceMinor:String(debit-credit),version:String(r.version),allowedActions:['journals.view',...(r.state==='DRAFT'&&r.branch_active&&canChange&&a.actions.includes('journals.edit')&&a.actions.includes('journals.accounts.lookup')?['journals.edit']:[]),...(r.state==='DRAFT'&&r.branch_active&&canChange&&a.actions.includes('journals.post')?['journals.post']:[]),...(a.actions.includes('journals.history')?['journals.history']:[]),...(r.state==='POSTED'&&r.branch_active&&['journals.correct','journals.create','journals.accounts.lookup'].every(k=>a.actions.includes(k))?['journals.correct']:[])]};
}
async function journalRow(tx:Tx,a:AuthorizedIdentity,target:string){const r=await directory(tx,a).where('j.id',target).select(...columns(tx)).first() as Journal|undefined;if(!r)throw absent();return r;}
export async function journals(tx:Tx,a:AuthorizedIdentity,raw:unknown){
 const {q,limit,cursor}=pageInput(raw,['branchIds','from','to','state','search']),from=q.from===undefined?undefined:journalDate(q.from),to=q.to===undefined?undefined:journalDate(q.to),search=searchText(q.search),state=q.state;
 if(from&&to&&from>to)throw invalid('to','Choose an end date on or after the start date.');
 if(state!==undefined&&state!=='DRAFT'&&state!=='POSTED')throw invalid('state','Choose Draft or Posted.');
 let branchIds:string[]|undefined;
 if(q.branchIds!==undefined){if(typeof q.branchIds!=='string'||q.branchIds.length>3700)throw invalid('branchIds','Choose up to 100 assigned branches.');branchIds=q.branchIds.split(',').map(v=>id(v,'branchIds')).sort();if(branchIds.length>100||new Set(branchIds).size!==branchIds.length)throw invalid('branchIds','Choose distinct assigned branches.');const allowed=await journalBranches(tx,a,'journals.view').whereIn('l.id',branchIds);if(allowed.length!==branchIds.length)throw denied();}
 const key=requireAdminKeys(process.env).cursor,binding=cursorBinding(key,a,'journals-directory',{branchIds,from,to,state,search,limit}),anchor=decodeCursor(key,binding,cursor),query=directory(tx,a);
 if(branchIds)query.whereIn('j.branch_id',branchIds);if(from)query.where('j.reference_date','>=',from);if(to)query.where('j.reference_date','<=',to);if(state)query.where('j.state',state);
 if(search)query.where(function(){this.whereRaw("lower(j.narration) LIKE lower(?) ESCAPE '!'",[prefixPattern(search)]).orWhereRaw("('JV-'||j.number::text) LIKE upper(?) ESCAPE '!'",[prefixPattern(search)]);});
 if(anchor)query.whereRaw('(j.reference_date < ?::date OR (j.reference_date=?::date AND j.id>?::uuid))',[anchor[0],anchor[0],anchor[1]]);
 const rows=await query.select(...columns(tx)).orderBy('j.reference_date','desc').orderBy('j.id').limit(limit+1) as Journal[],page=rows.slice(0,limit),last=page.at(-1);
 return {items:page.map(r=>journalView(a,r)),nextCursor:rows.length>limit&&last?encodeCursor(key,binding,[last.reference_date,last.id]):null};
}
export async function journalDetail(tx:Tx,a:AuthorizedIdentity,target:unknown){
 const ref=id(target,'journalId');
 // Lock the scoped header before projecting its lines, so a concurrent draft edit cannot mix versions.
 const held=await directory(tx,a).where('j.id',ref).select('j.id').forShare('j').first();
 if(!held)throw absent();
 const r=await journalRow(tx,a,ref);
 const lines=await tx('journals_line as l').join('journals_account as a','a.id','l.account_id').where('l.journal_id',r.id).select('l.ordinal','l.account_id','l.debit_minor','l.credit_minor','l.tag','a.active',tx.raw('coalesce(l.account_code_snapshot,a.code) AS code'),tx.raw('coalesce(l.account_name_snapshot,a.name) AS name')).orderBy('l.ordinal').limit(101) as {ordinal:number;account_id:string;debit_minor:string;credit_minor:string;tag:string|null;active:boolean;code:string;name:string}[];
 const view=journalView(a,r);if(!lines.length||lines.length>100)throw new Error('Journal line invariant');
 const totals=journalTotals(lines.map(l=>({debitMinor:String(l.debit_minor),creditMinor:String(l.credit_minor)})));
 if(totals.debitMinor!==view.debitMinor||totals.creditMinor!==view.creditMinor)throw new ApiFault(409,{code:'STALE_RECORD',message:'This journal has changed. Refresh and review the latest details.'});
 const original=r.correction_of?await tx('journals_document').where({id:r.correction_of,branch_id:r.branch_id,state:'POSTED'}).first('id','number'):null;if(r.correction_of&&!original)throw new Error('Journal correction invariant');
 return {...view,narration:r.narration,...(original?{correctionSource:{id:original.id,numberDisplay:'JV-'+original.number}}:{}),lines:lines.map(l=>({ordinal:l.ordinal,accountId:l.account_id,code:l.code,name:l.name,active:l.active,debitMinor:String(l.debit_minor),creditMinor:String(l.credit_minor),tag:l.tag}))};
}
async function lockAccounts(tx:Tx,lines:readonly JournalLineInput[]){
 const refs=[...new Set(lines.map(l=>l.accountId))].sort(),rows=await tx<Account>('journals_account').whereIn('id',refs).orderBy('id').forShare();
 if(rows.length!==refs.length||rows.some(r=>!r.active))throw invalid('lines','Choose active accounts for every journal line.');return rows;
}
async function insertLines(tx:Tx,ref:string,lines:readonly JournalLineInput[]){
 await tx('journals_line').insert(lines.map((l,i)=>({id:randomUUID(),journal_id:ref,ordinal:i+1,account_id:l.accountId,debit_minor:l.debitMinor,credit_minor:l.creditMinor,tag:l.tag})));
}
export async function saveJournal(tx:Tx,a:AuthorizedIdentity,target:unknown,raw:unknown){
 const create=target===null,action=create?'journals.create':'journals.edit',ref=create?null:id(target,'journalId'),x=create?journalCreate(raw):journalEdit(raw);
 requireActions(a,'journals.view',action,'journals.accounts.lookup');
 const hint=ref?await journalRow(tx,a,ref):null,correction='correctionOf'in x?x.correctionOf:hint?.correction_of??null;
 if(correction)requireActions(a,'journals.correct');
 const branch='branchId'in x?x.branchId:hint!.branch_id;
 await journalBranch(tx,a,action,branch);
 const digest=changeDigest(requireAdminKeys(process.env).operation,action,ref,x);await lockKey(tx,a,action,x.requestKey);const old=await operation(tx,a,action,x.requestKey);
 if(old){if(old.branch_id!==branch||ref&&old.result_ref!==ref)throw denied();const result=await replay(tx,a,old);assertSamePayload(old.digest,digest);return result;}
 await journalBranch(tx,a,action,branch,true);
 if(create){
  const data=x as ReturnType<typeof journalCreate>,newId=randomUUID();
  if(correction)await lockCorrectionSource(tx,a,branch,correction);
  await tx('journals_document').insert({id:newId,branch_id:branch,reference_date:data.referenceDate,narration:data.narration,created_by:a.user.id,correction_of:correction});
  await lockAccounts(tx,data.lines);await insertLines(tx,newId,data.lines);
  return record(tx,a,action,x.requestKey,branch,newId,'1',digest,['referenceDate','narration','lines',...(correction?['correctionSource']:[])]);
 }
 const data=x as ReturnType<typeof journalEdit>,row=await lockDraftAndOriginal(tx,a,branch,ref!,correction);if(!row||row.state!=='DRAFT'||String(row.version)!==data.expectedVersion)throw stale();
 if(data.lines){await lockAccounts(tx,data.lines);await tx('journals_line').where({journal_id:ref!}).delete();await insertLines(tx,ref!,data.lines);}
 const version=nextVersion(String(row.version));
 await tx('journals_document').where({id:ref!,branch_id:branch}).update({...(data.referenceDate!==undefined?{reference_date:data.referenceDate}:{}),...(data.narration!==undefined?{narration:data.narration}:{}),version,updated_at:tx.raw('clock_timestamp()')});
 return record(tx,a,action,x.requestKey,branch,ref!,version,digest,['referenceDate','narration','lines'].filter(k=>Object.hasOwn(data,k)));
}

/** Only this owner posts; the enclosing authorization UoW commits all writes or none. */
export async function postJournal(tx:Tx,a:AuthorizedIdentity,target:unknown,raw:unknown){
 const action='journals.post' as const;
 requireActions(a,'journals.view',action);
 const ref=id(target,'journalId'),x=journalPost(raw),hint=await journalRow(tx,a,ref),branch=hint.branch_id;if(hint.correction_of)requireActions(a,'journals.correct');
 await journalBranch(tx,a,action,branch);
 const digest=changeDigest(requireAdminKeys(process.env).operation,action,ref,x);
 await lockKey(tx,a,action,x.requestKey);
 const old=await operation(tx,a,action,x.requestKey);
 if(old){if(old.branch_id!==branch||old.result_ref!==ref)throw denied();const result=await replay(tx,a,old);assertSamePayload(old.digest,digest);return result;}
 await journalBranch(tx,a,action,branch,true);
 const row=await lockDraftAndOriginal(tx,a,branch,ref,hint.correction_of);
 if(!row||row.state!=='DRAFT'||String(row.version)!==x.expectedVersion)throw stale();
 const stored=await tx('journals_line').where({journal_id:ref}).select('id','account_id','debit_minor','credit_minor','tag').orderBy('ordinal').limit(101) as {id:string;account_id:string;debit_minor:string;credit_minor:string;tag:string|null}[];
 const lines=stored.map(l=>({accountId:l.account_id,debitMinor:String(l.debit_minor),creditMinor:String(l.credit_minor),tag:l.tag}));
 postingTotals(lines);
 const accounts=await lockAccounts(tx,lines),byId=new Map(accounts.map(v=>[v.id,v]));
 for(const l of stored){const account=byId.get(l.account_id)!;const n=await tx('journals_line').where({id:l.id,journal_id:ref}).update({account_code_snapshot:account.code,account_name_snapshot:account.name});if(n!==1)throw stale();}
 const version=nextVersion(String(row.version));
 // Nonstatutory number allocated only for this posting; sequence gaps on rollback are permitted.
 const n=await tx('journals_document').where({id:ref,branch_id:branch,state:'DRAFT',version:x.expectedVersion}).update({state:'POSTED',number:tx.raw("nextval('journals_number_seq')"),posted_by:a.user.id,posted_at:tx.raw('statement_timestamp()'),updated_at:tx.raw('clock_timestamp()'),version});
 if(n!==1)throw stale();
 return record(tx,a,action,x.requestKey,branch,ref,version,digest,['state','number','postedAt','accountSnapshots']);
}

/** No automatic reversal. Original is immutable, same branch, and current correction grant is required. */
async function lockCorrectionSource(tx:Tx,a:AuthorizedIdentity,branch:string,source:string){
 requireActions(a,'journals.correct');
 const original=await directory(tx,a).where({'j.id':source,'j.branch_id':branch,'j.state':'POSTED'}).select('j.id').forShare('j').first();
 if(!original)throw invalid('correctionOf','Choose a permitted posted journal from the same branch.');
}
async function lockDraftAndOriginal(tx:Tx,a:AuthorizedIdentity,branch:string,ref:string,source:string|null){
 if(source)requireActions(a,'journals.correct');
 // Acquire owner rows in a stable order, preserving the immutable original.
 const ids=source?[ref,source].sort():[ref];
 const rows=await tx('journals_document').where({branch_id:branch}).whereIn('id',ids).orderBy('id').forUpdate() as {id:string;state:string;version:string;correction_of:string|null}[];
 const row=rows.find(r=>r.id===ref);
 if(!row||row.correction_of!==source)throw stale();
 if(source&&!rows.some(r=>r.id===source&&r.state==='POSTED'))throw invalid('correctionOf','Choose a permitted posted journal from the same branch.');
 return row;
}
export async function journalHistory(tx:Tx,a:AuthorizedIdentity,target:unknown,raw:unknown){
 requireActions(a,'journals.view','journals.history');
 const ref=id(target,'journalId'),r=await journalRow(tx,a,ref),{limit,cursor}=pageInput(raw),key=requireAdminKeys(process.env).cursor,binding=cursorBinding(key,a,'journal-history',{ref,limit}),anchor=decodeCursor(key,binding,cursor);
 const q=tx('journals_audit').where({target_kind:'JOURNAL',target_ref:ref,branch_id:r.branch_id}).select('id','actor_id','action','version','occurred_at');
 if(anchor)q.where('version','<',anchor[0]);
 const rows=await q.orderBy('version','desc').limit(limit+1) as {id:string;actor_id:string;action:string;version:string;occurred_at:Date}[],page=rows.slice(0,limit),last=page.at(-1),labels=await actorLabels(tx,page.map(v=>v.actor_id));
 return {items:page.map(v=>({action:v.action,version:String(v.version),at:new Date(v.occurred_at).toISOString(),actorDisplay:labels.get(v.actor_id)??'Authorized user'})),nextCursor:rows.length>limit&&last?encodeCursor(key,binding,[String(last.version),last.id]):null};
}
