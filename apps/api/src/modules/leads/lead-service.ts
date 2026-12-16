import {noteWorkspaceChange} from '../../platform/workspace-changes.ts';
import {randomUUID} from 'node:crypto';
import {ApiFault} from '../../platform/http-fault.ts';
import type {AuthorizedIdentity,Tx} from '../identity/public.ts';
import {absent,denied,id,invalid,requireActions,requireAdminKeys,changeDigest,assertSamePayload,cursorBinding,decodeCursor,encodeCursor,pageInput,searchText,prefixPattern,stale,nextVersion} from '../identity/public.ts';
import {leadReadBranches,resolveScope} from '../locations/public.ts';
import {leadInterestProducts} from '../products/public.ts';
import {customerSnapshot,normalizeCustomerMobile,CustomerInputError} from '../customers/public.ts';
import {leadAssignmentOptions,leadAssignmentTarget,leadAssigneeActive} from '../employees/public.ts';
import {leadContact,leadDate,LEAD_STATES,leadFields,leadAssignment,leadFollowup,leadStatusChange} from './lead-input.ts';
import type {LeadStatus} from './lead-input.ts';
type Row={id:string;branch_id:string;branch_name:string;branch_active:boolean;customer_id:string|null;customer_name:string;mobile_e164:string;alternate_mobile_e164:string|null;inquiry_date:string;interest_sku_id:string|null;interest_text:string|null;interest_label_snapshot:string;expected_timeline:string;notes:string|null;assigned_employee_id:string|null;assigned_name_snapshot:string|null;followup_at:Date|null;status:LeadStatus;version:string};
type Op={actor_id:string;action_key:string;request_key:string;branch_id:string;result_ref:string;result_version:string;payload_digest:Buffer;customer_lookup_required:boolean};
const ACTION='leads.create';
async function branch(tx:Tx,a:AuthorizedIdentity,action:string,ref:string,historical=false){try{const scope=await resolveScope(a,action,ref,historical?'HISTORICAL_READ':'ACTIVE_WRITE',tx);if(scope.type!=='BRANCH')throw denied();return scope;}catch(e){if(e instanceof ApiFault&&e.status===404)throw denied();throw e;}}
function directory(tx:Tx,a:AuthorizedIdentity){requireActions(a,'leads.view');return tx('leads_inquiry as i').join(leadReadBranches(tx,a).as('b'),'b.id','i.branch_id');}
function projection(r:Row,a:AuthorizedIdentity){
 return {id:r.id,branchId:r.branch_id,branchName:r.branch_name,name:r.customer_name,mobileDisplay:'+91 ••••••'+r.mobile_e164.slice(-4),interestLabel:r.interest_label_snapshot,inquiryDate:r.inquiry_date,expectedTimeline:r.expected_timeline,status:r.status,version:String(r.version),...(r.assigned_name_snapshot?{assignedName:r.assigned_name_snapshot}:{}),...(r.status==='FOLLOW_UP_SCHEDULED'&&r.followup_at?{followupAt:new Date(r.followup_at).toISOString()}:{}),allowedActions:a.actions.filter(k=>(['leads.view','leads.history'].includes(k)||r.branch_active&&['leads.assign','leads.followup','leads.status','leads.edit'].includes(k)))};
}
function columns(tx:Tx){return ['i.id','i.branch_id','b.name as branch_name','b.active as branch_active','i.customer_name','i.mobile_e164','i.interest_label_snapshot','i.expected_timeline','i.assigned_name_snapshot','i.followup_at','i.status','i.version',tx.raw("to_char(i.inquiry_date,'YYYY-MM-DD') AS inquiry_date")];}
export function leadDirectoryCounts(row:Record<string,unknown>|undefined){
 const read=(k:string)=>{const v=row?.[k];if(typeof v!=='string'||!/^\d+$/.test(v)||!Number.isSafeInteger(Number(v)))throw new ApiFault(503,{code:'LEAD_TOTALS_UNAVAILABLE',message:'Lead totals are temporarily unavailable. Refresh to try again.'});return Number(v);};
 const result={total:read('total'),open:read('open'),overdue:read('overdue'),today:read('today'),upcoming:read('upcoming'),converted:read('converted'),lost:read('lost')};
 if(result.open+result.converted+result.lost!==result.total||result.overdue+result.today+result.upcoming>result.open)throw new ApiFault(503,{code:'LEAD_TOTALS_UNAVAILABLE',message:'Lead totals are temporarily unavailable. Refresh to try again.'});
 return result;
}
export async function listLeads(tx:Tx,a:AuthorizedIdentity,raw:unknown,env:Readonly<Record<string,string|undefined>>=process.env){
 const {q,limit,cursor}=pageInput(raw,['branchIds','from','to','status','search','employeeId','followupFrom','followupTo','includeSummary','bucket','sort']);
 const branchIds=q.branchIds===undefined?undefined:typeof q.branchIds==='string'&&q.branchIds.length<=3700?q.branchIds.split(',').map(v=>id(v,'branchIds')).sort():(()=>{throw invalid('branchIds','Choose assigned branches.');})();
 if(branchIds&&(!branchIds.length||branchIds.length>100||new Set(branchIds).size!==branchIds.length))throw invalid('branchIds','Choose distinct assigned branches.');
 if(branchIds&&(await leadReadBranches(tx,a).whereIn('l.id',branchIds)).length!==branchIds.length)throw denied();
 const from=q.from===undefined?undefined:leadDate(q.from,'from'),to=q.to===undefined?undefined:leadDate(q.to,'to');
 if(from&&to&&from>to)throw invalid('to','Choose an end date on or after the start date.');
 const employeeId=q.employeeId===undefined?undefined:id(q.employeeId,'employeeId'),followupFrom=q.followupFrom===undefined?undefined:leadDate(q.followupFrom,'followupFrom'),followupTo=q.followupTo===undefined?undefined:leadDate(q.followupTo,'followupTo');
 if(followupFrom&&followupTo&&followupFrom>followupTo)throw invalid('followupTo','Choose an end date on or after the follow-up start date.');
 const status=q.status;if(status!==undefined&&!LEAD_STATES.some(v=>v===status))throw invalid('status','Choose a valid inquiry status.');
 const bucket=q.bucket,sort=q.sort,includeSummary=q.includeSummary;
 if(bucket!==undefined&&!['open','overdue','today','upcoming','scheduled'].some(v=>v===bucket))throw invalid('bucket','Choose a valid lead filter.');
 if(sort!==undefined&&(sort!=='followup'||!['overdue','today','upcoming','scheduled'].some(v=>v===bucket)))throw invalid('sort','Choose an active follow-up view.');
 if(includeSummary!==undefined&&includeSummary!=='true')throw invalid('includeSummary','Choose valid lead filters.');
 const clock=new Date(),now=clock.toISOString(),local=new Date(clock.getTime()+19800000),nextDay=new Date(Date.UTC(local.getUTCFullYear(),local.getUTCMonth(),local.getUTCDate()+1)-19800000).toISOString();
 const search=searchText(q.search);let mobile:string|undefined;
 if(search)try{mobile=normalizeCustomerMobile(search);}catch(e){if(!(e instanceof CustomerInputError))throw e;}
 const key=requireAdminKeys(env).cursor,binding=cursorBinding(key,a,'leads-directory',{branchIds,from,to,status,search,employeeId,followupFrom,followupTo,limit,...(bucket?{bucket}:{}),...(sort?{sort}:{})}),anchor=decodeCursor(key,binding,cursor);
 const query=directory(tx,a);
 if(branchIds)query.whereIn('i.branch_id',branchIds);if(from)query.where('i.inquiry_date','>=',from);if(to)query.where('i.inquiry_date','<=',to);if(status!==undefined)query.where('i.status',String(status));
 if(employeeId)query.where('i.assigned_employee_id',employeeId);
 if(followupFrom||followupTo)query.where('i.status','FOLLOW_UP_SCHEDULED');
 if(followupFrom)query.whereRaw("i.followup_at >= (?::date::timestamp AT TIME ZONE 'Asia/Kolkata')",[followupFrom]);
 if(followupTo)query.whereRaw("i.followup_at < ((?::date+1)::timestamp AT TIME ZONE 'Asia/Kolkata')",[followupTo]);
 if(mobile)query.where('i.mobile_e164',mobile);else if(search)query.whereRaw("lower(i.customer_name) LIKE lower(?) ESCAPE '!'",[prefixPattern(search)]);
 const active="i.status = 'FOLLOW_UP_SCHEDULED' AND i.followup_at IS NOT NULL";
 let summary: {total:number;open:number;overdue:number;today:number;upcoming:number;converted:number;lost:number}|undefined;
 if(includeSummary==='true'){
  const result=await query.clone().select(tx.raw("count(*)::text AS total"),tx.raw("count(*) FILTER (WHERE i.status IN ('NEW','IN_PROGRESS','FOLLOW_UP_SCHEDULED'))::text AS open"),tx.raw("count(*) FILTER (WHERE "+active+" AND i.followup_at < ?::timestamptz)::text AS overdue",[now]),tx.raw("count(*) FILTER (WHERE "+active+" AND i.followup_at >= ?::timestamptz AND i.followup_at < ?::timestamptz)::text AS today",[now,nextDay]),tx.raw("count(*) FILTER (WHERE "+active+" AND i.followup_at >= ?::timestamptz)::text AS upcoming",[nextDay]),tx.raw("count(*) FILTER (WHERE i.status='CONVERTED')::text AS converted"),tx.raw("count(*) FILTER (WHERE i.status='LOST')::text AS lost")).first() as Record<string,unknown>|undefined;
  summary=leadDirectoryCounts(result);
 }
 if(bucket==='open')query.whereIn('i.status',['NEW','IN_PROGRESS','FOLLOW_UP_SCHEDULED']);
 else if(bucket){query.where('i.status','FOLLOW_UP_SCHEDULED').whereNotNull('i.followup_at');
  if(bucket==='overdue')query.where('i.followup_at','<',now);
  if(bucket==='today')query.where('i.followup_at','>=',now).where('i.followup_at','<',nextDay);
  if(bucket==='upcoming')query.where('i.followup_at','>=',nextDay);
 }
 if(anchor){
  if(sort==='followup'){if(!Number.isFinite(Date.parse(anchor[0])))throw invalid('cursor','Refresh the list to continue.');query.whereRaw('(i.followup_at,i.id) > (?::timestamptz,?::uuid)',anchor);}
  else query.whereRaw('(i.inquiry_date < ?::date OR (i.inquiry_date = ?::date AND i.id > ?::uuid))',[anchor[0],anchor[0],anchor[1]]);
 }
 const rows=await query.select(...columns(tx)).orderBy(sort==='followup'?'i.followup_at':'i.inquiry_date',sort==='followup'?'asc':'desc').orderBy('i.id').limit(limit+1) as Row[],page=rows.slice(0,limit),last=page.at(-1);
 return {items:page.map(r=>projection(r,a)),nextCursor:rows.length>limit&&last?encodeCursor(key,binding,[sort==='followup'?new Date(last.followup_at!).toISOString():last.inquiry_date,last.id]):null,...(summary?{summary}:{})};
}
async function detailRow(tx:Tx,a:AuthorizedIdentity,ref:string){
 const row=await directory(tx,a).where('i.id',ref).select(...columns(tx),'i.customer_id','i.alternate_mobile_e164','i.interest_sku_id','i.interest_text','i.notes','i.assigned_employee_id').first() as Row|undefined;
 if(!row)throw absent();return row;
}
export async function leadDetail(tx:Tx,a:AuthorizedIdentity,ref:unknown){
 const r=await detailRow(tx,a,id(ref,'leadId'));
 return {...projection(r,a),...(r.assigned_employee_id?{assigneeActive:await leadAssigneeActive(tx,a,r.branch_id,r.assigned_employee_id)}:{}),mobile:r.mobile_e164,alternateMobile:r.alternate_mobile_e164,notes:r.notes,interestText:r.interest_text,...(r.interest_sku_id?{interestSkuId:r.interest_sku_id}:{}),...(r.customer_id&&a.actions.includes('customers.lookup')?{customerId:r.customer_id}:{})};
}
export async function leadProductOptions(tx:Tx,a:AuthorizedIdentity,raw:unknown){
 const x=leadFields(raw,['branchId','search'],['action']),branchId=id(x.branchId,'branchId'),search=searchText(x.search),action=x.action===undefined?ACTION:x.action;
 if(action!=='leads.create'&&action!=='leads.edit')throw invalid('action','Choose the inquiry action.');requireActions(a,'leads.view',action);await branch(tx,a,action,branchId);if(!search)return {items:[]};
 const q=leadInterestProducts(a,tx,action);
 const rows=await q.where(function(){this.whereRaw("lower(f.name) LIKE lower(?) ESCAPE '!'",[prefixPattern(search)]).orWhereRaw("lower(s.item_code) LIKE lower(?) ESCAPE '!'",[prefixPattern(search)]);}).orderBy('f.name').orderBy('s.id').limit(50) as {id:string;productName:string;itemCode:string}[];
 return {items:rows.map(r=>({id:r.id,label:interestLabel(r)}))};
}
function interestLabel(r:{productName:string;itemCode:string}){const s=r.productName+' · '+r.itemCode;if([...s].length>240)throw invalid('interestSkuId','The selected product label is too long. Review the product master.');return s;}
async function operation(tx:Tx,a:AuthorizedIdentity,key:string,action:string=ACTION){return tx<Op>('leads_operation').where({actor_id:a.user.id,action_key:action,request_key:key}).first();}
function confirmed(o:Pick<Op,'result_ref'|'result_version'>){return {state:'CONFIRMED' as const,resultRef:o.result_ref,resultVersion:String(o.result_version)};}
export async function leadOperationStatus(tx:Tx,a:AuthorizedIdentity,key:unknown,raw:unknown){
 const q=leadFields(raw,['action']);if(typeof q.action!=='string'||![ACTION,'leads.assign','leads.followup','leads.status','leads.edit'].includes(q.action))throw invalid('action','Choose the original inquiry action.');const action=q.action;requireActions(a,'leads.view',action);
 const o=await operation(tx,a,id(key,'requestKey'),action);if(!o)throw absent();await branch(tx,a,action,o.branch_id,true);await branch(tx,a,'leads.view',o.branch_id,true);if(o.customer_lookup_required)requireActions(a,'customers.lookup');return confirmed(o);
}
export async function createLead(tx:Tx,a:AuthorizedIdentity,raw:unknown,env:Readonly<Record<string,string|undefined>>=process.env){
 requireActions(a,'leads.view',ACTION);const x=leadContact(raw,true),branchId=x.branchId!;if(x.customerId)requireActions(a,'customers.lookup');
 await branch(tx,a,ACTION,branchId,true);await branch(tx,a,'leads.view',branchId,true);
 const digest=changeDigest(requireAdminKeys(env).operation,ACTION,null,x);
 await tx.raw('SELECT pg_advisory_xact_lock(hashtextextended(?,0))',['leads|'+a.user.id+'|'+ACTION+'|'+x.requestKey]);
 const old=await operation(tx,a,x.requestKey);
 if(old){await branch(tx,a,ACTION,old.branch_id,true);await branch(tx,a,'leads.view',old.branch_id,true);if(old.branch_id!==branchId)throw denied();if(old.customer_lookup_required)requireActions(a,'customers.lookup');assertSamePayload(old.payload_digest,digest);return confirmed(old);}
 await branch(tx,a,ACTION,branchId);
 if(x.customerId){const customer=await customerSnapshot(a,branchId,x.customerId,tx,ACTION);if(customer.name!==x.name||customer.mobile!==x.mobile)throw invalid('customerId','Review the selected customer contact or remove the link.');}
 let label=x.interestText;
 if(x.interestSkuId){const product=await leadInterestProducts(a,tx,ACTION).where('s.id',x.interestSkuId).forShare('s','f').first() as {productName:string;itemCode:string}|undefined;if(!product)throw invalid('interestSkuId','Select an available product or enter manual interest.');label=interestLabel(product);}
 if(!label)throw invalid('interestText','Enter product interest.');
 const ref=randomUUID();await tx('leads_inquiry').insert({id:ref,branch_id:branchId,customer_id:x.customerId,customer_name:x.name,mobile_e164:x.mobile,alternate_mobile_e164:x.alternateMobile,inquiry_date:x.inquiryDate,interest_sku_id:x.interestSkuId,interest_text:x.interestText,interest_label_snapshot:label,expected_timeline:x.expectedTimeline,notes:x.notes,created_by:a.user.id});
 await tx('leads_history').insert({id:randomUUID(),lead_id:ref,branch_id:branchId,actor_id:a.user.id,action:'CREATE',version:'1',prior_state:null,new_state:JSON.stringify({status:'NEW',assignedEmployeeId:null,assignedName:null,followupAt:null}),safe_changes:JSON.stringify({fields:['contact','inquiryDate','interest','expectedTimeline','notes'],policyVersion:a.policyVersion}),request_key:x.requestKey});
 await tx('leads_operation').insert({actor_id:a.user.id,action_key:ACTION,request_key:x.requestKey,branch_id:branchId,payload_digest:digest,result_ref:ref,result_version:'1',customer_lookup_required:!!x.customerId});
 noteWorkspaceChange(tx,branchId,'lead');
 return confirmed({result_ref:ref,result_version:'1'});
}
export async function leadHistory(tx:Tx,a:AuthorizedIdentity,ref:unknown,raw:unknown,env:Readonly<Record<string,string|undefined>>=process.env){
 requireActions(a,'leads.view','leads.history');const lead=await detailRow(tx,a,id(ref,'leadId'));const {limit,cursor}=pageInput(raw),key=requireAdminKeys(env).cursor,binding=cursorBinding(key,a,'lead-history',{lead:lead.id,limit}),anchor=decodeCursor(key,binding,cursor);
 const q=tx('leads_history').where({lead_id:lead.id,branch_id:lead.branch_id}).select('id','action','at','version','prior_state','new_state');
 if(anchor)q.where('version','<',anchor[0]);
 const rows=await q.orderBy('version','desc').limit(limit+1) as {id:string;action:string;at:Date;version:string;prior_state:unknown;new_state:unknown}[],page=rows.slice(0,limit),last=page.at(-1);
 return {items:page.map(h=>({action:h.action,at:new Date(h.at).toISOString(),version:String(h.version),priorState:h.prior_state,newState:h.new_state})),nextCursor:rows.length>limit&&last?encodeCursor(key,binding,[String(last.version),last.id]):null};
}

export async function leadEmployeeOptions(tx:Tx,a:AuthorizedIdentity,raw:unknown){
 const x=leadFields(raw,['branchId'],['search']),branchId=id(x.branchId,'branchId');await branch(tx,a,'leads.assign',branchId);
 return {items:await leadAssignmentOptions(tx,a,branchId,searchText(x.search))};
}
type ChangeAction='leads.assign'|'leads.followup'|'leads.status'|'leads.edit';
type ChangePatch=Partial<Pick<Row,'assigned_employee_id'|'assigned_name_snapshot'|'followup_at'|'status'|'customer_id'|'customer_name'|'mobile_e164'|'alternate_mobile_e164'|'inquiry_date'|'interest_sku_id'|'interest_text'|'interest_label_snapshot'|'expected_timeline'|'notes'>>;
function state(r:Pick<Row,'assigned_employee_id'|'assigned_name_snapshot'|'followup_at'|'status'>){return {status:r.status,assignedEmployeeId:r.assigned_employee_id,assignedName:r.assigned_name_snapshot,followupAt:r.followup_at?new Date(r.followup_at).toISOString():null};}
export async function changeLead(tx:Tx,a:AuthorizedIdentity,target:unknown,action:ChangeAction,raw:unknown,env:Readonly<Record<string,string|undefined>>=process.env){
 requireActions(a,'leads.view',action);
 const ref=id(target,'leadId'),x=action==='leads.edit'?leadContact(raw,false):action==='leads.assign'?leadAssignment(raw):action==='leads.followup'?leadFollowup(raw):leadStatusChange(raw);
 if('customerLinkSpecified'in x&&x.customerLinkSpecified)requireActions(a,'customers.lookup');
 const digest=changeDigest(requireAdminKeys(env).operation,action,ref,x);
 await tx.raw('SELECT pg_advisory_xact_lock(hashtextextended(?,0))',['leads|'+a.user.id+'|'+action+'|'+x.requestKey]);
 const old=await operation(tx,a,x.requestKey,action);
 if(old){await branch(tx,a,action,old.branch_id,true);await branch(tx,a,'leads.view',old.branch_id,true);if(old.result_ref!==ref)throw denied();if(old.customer_lookup_required)requireActions(a,'customers.lookup');assertSamePayload(old.payload_digest,digest);return confirmed(old);}
 const hint=await detailRow(tx,a,ref);await branch(tx,a,action,hint.branch_id);
 let patch:ChangePatch;
 if('name'in x){
  const customerId=x.customerLinkSpecified?x.customerId:hint.customer_id;
  if(x.customerLinkSpecified&&customerId){
   const customer=await customerSnapshot(a,hint.branch_id,customerId,tx,'leads.edit');
   if(customer.name!==x.name||customer.mobile!==x.mobile)throw invalid('customerId','Review the selected customer contact or remove the link.');
  }else if(customerId&&(x.name!==hint.customer_name||x.mobile!==hint.mobile_e164))throw invalid('mobile','Review the customer link with an authorized user before changing the linked contact.');
  let label=x.interestText;
  if(x.interestSkuId){
   if(x.interestSkuId===hint.interest_sku_id)label=hint.interest_label_snapshot;
   else{const product=await leadInterestProducts(a,tx,'leads.edit').where('s.id',x.interestSkuId).forShare('s','f').first() as {productName:string;itemCode:string}|undefined;if(!product)throw invalid('interestSkuId','Select an available product or enter manual interest.');label=interestLabel(product);}
  }
  if(!label)throw invalid('interestText','Enter product interest.');
  patch={customer_id:customerId,customer_name:x.name,mobile_e164:x.mobile,alternate_mobile_e164:x.alternateMobile,inquiry_date:x.inquiryDate,interest_sku_id:x.interestSkuId,interest_text:x.interestText,interest_label_snapshot:label,expected_timeline:x.expectedTimeline,notes:x.notes};
 }else if('employeeId'in x){
  const target=x.employeeId?await leadAssignmentTarget(tx,a,hint.branch_id,x.employeeId):null;
  if(x.employeeId&&!target)throw invalid('employeeId','Choose an employee currently eligible for this branch.');
  patch={assigned_employee_id:target?.id??null,assigned_name_snapshot:target?.name??null};
 }else if('followupAt'in x){patch={followup_at:new Date(x.followupAt),status:'FOLLOW_UP_SCHEDULED'};}
 else patch={status:x.status};
 const row=await tx<Row>('leads_inquiry').where({id:ref,branch_id:hint.branch_id}).forUpdate().first();
 if(!row||String(row.version)!==x.expectedVersion)throw stale();
 const version=nextVersion(String(row.version)),changed=await tx('leads_inquiry').where({id:ref,branch_id:row.branch_id,version:x.expectedVersion}).update({...patch,version,updated_at:tx.fn.now()});
 if(changed!==1)throw stale();
 const event=action==='leads.edit'?'EDIT':action==='leads.assign'?'ASSIGN':action==='leads.followup'?'FOLLOWUP':'STATUS';
 await tx('leads_history').insert({id:randomUUID(),lead_id:ref,branch_id:row.branch_id,actor_id:a.user.id,action:event,version,prior_state:JSON.stringify(state(row)),new_state:JSON.stringify(state({...row,...patch})),safe_changes:JSON.stringify({fields:Object.keys(patch),policyVersion:a.policyVersion}),request_key:x.requestKey});
 await tx('leads_operation').insert({actor_id:a.user.id,action_key:action,request_key:x.requestKey,branch_id:row.branch_id,payload_digest:digest,result_ref:ref,result_version:version,customer_lookup_required:'customerLinkSpecified'in x&&x.customerLinkSpecified===true});
 noteWorkspaceChange(tx,row.branch_id,'lead');
 return confirmed({result_ref:ref,result_version:version});
}

/** Read-only filter options derived solely from the current actor's permitted lead scope. */
export async function leadBranchOptions(tx:Tx,a:AuthorizedIdentity,raw:unknown){
 const x=leadFields(raw,[],['search']),search=searchText(x.search),q=leadReadBranches(tx,a);
 if(search)q.whereRaw("lower(l.name) LIKE lower(?) ESCAPE '!'",[prefixPattern(search)]);
 return {items:await q.orderBy('l.name').orderBy('l.id').limit(50) as {id:string;name:string;active:boolean}[]};
}
export async function leadAssigneeOptions(tx:Tx,a:AuthorizedIdentity,raw:unknown){
 const x=leadFields(raw,[],['branchId','search']),search=searchText(x.search),branchId=x.branchId===undefined?undefined:id(x.branchId,'branchId');
 if(branchId&&!(await leadReadBranches(tx,a).where('l.id',branchId).first()))throw denied();
 const scoped=directory(tx,a).whereNotNull('i.assigned_employee_id').whereNotNull('i.assigned_name_snapshot');
 if(branchId)scoped.where('i.branch_id',branchId);
 if(search)scoped.whereRaw("lower(i.assigned_name_snapshot) LIKE lower(?) ESCAPE '!'",[prefixPattern(search)]);
 const unique=scoped.distinctOn('i.assigned_employee_id').select('i.assigned_employee_id as id','i.assigned_name_snapshot as name').orderBy('i.assigned_employee_id').orderBy('i.updated_at','desc').orderBy('i.id');
 return {items:await tx.select('a.id','a.name').from(unique.as('a')).orderBy('a.name').orderBy('a.id').limit(50) as {id:string;name:string}[]};
}
