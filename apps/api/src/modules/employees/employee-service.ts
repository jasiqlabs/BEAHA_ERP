import {randomUUID} from 'node:crypto';
import {ApiFault} from '../../platform/http-fault.ts';
import {IdentityAuthService,absent,denied,invalid,id,stale,nextVersion,requireAdminKeys,changeDigest,assertSamePayload,bumpPolicy,cursorBinding,decodeCursor,encodeCursor,pageInput,searchText,queryActive,prefixPattern,actorLabels,employeeIdentityProjection,lockEmployeeBindingAccount,requireActions} from '../identity/public.ts';
import type {AuthorizedIdentity,Tx} from '../identity/public.ts';
import {employeeBranches,employeeBranch,employeeBranchUsers,employeeBindingBranch,employeeCurrentGrants,lockEmployeeBranches} from '../locations/public.ts';
import {employeePortalSelf} from './employee-portal.ts';
import {EmployeeInputError,parseEmployeeCreate,parseEmployeePatch,parseEmployeeStatus} from './employee-input.ts';
import type {SalarySettings} from './employee-input.ts';
export const E=Object.freeze({salaryView:'employees.payroll_settings.view',salaryManage:'employees.payroll_settings.manage',view:'employees.view',create:'employees.create',edit:'employees.edit',status:'employees.change_status',history:'employees.history',lookup:'employees.lookup'});
type Request={token:unknown;csrf?:unknown};
type Profile={id:string;user_id:string;branch_id:string;active:boolean;version:string};
type Projection=Profile & {name:string;name_key:string;mobile_display:string;role_name:string;account_active:boolean;role_active:boolean;portal_granted:boolean;branch_name:string;branch_active:boolean;grant_current:boolean};
type Receipt={actor_id:string;action_key:string;request_key:string;branch_id:string;original_branch_id:string|null;result_ref:string;result_version:string;digest:Buffer;salary_permission_required:boolean};
function parsed<T>(fn:()=>T):T{try{return fn();}catch(e){if(e instanceof EmployeeInputError)throw invalid(e.field,e.message);throw e;}}
const unavailableAccount=()=>invalid('userId','Select an eligible existing user account or contact your administrator.');
const duplicate=()=>new ApiFault(409,{code:'EMPLOYEE_EXISTS',field:'userId',message:'Employee profile already exists. Open the existing profile or select another account.'});
function branchIds(x:unknown):string[]{
 if(x===undefined)return [];
 if(typeof x!=='string'||!x||x.length>1850)throw invalid('branchIds','Select permitted workplaces.');
 const ids=x.split(',').map(x=>id(x,'branchIds'));if(ids.length>50||new Set(ids).size!==ids.length)throw invalid('branchIds','Select up to 50 different workplaces.');return ids.sort();
}
function base(tx:Tx,a:AuthorizedIdentity,search=''){
 const scopes=employeeBranches(tx,a,E.view);
 const users=tx('employees_profile').whereIn('branch_id',employeeBranches(tx,a,E.view).clearSelect().select('l.id')).select('user_id');
 const identities=employeeIdentityProjection(tx,a,E.view,users,search);
 return tx('employees_profile as p').join(scopes.as('b'),'b.id','p.branch_id').join(identities.as('u'),'u.user_id','p.user_id')
 .leftJoin(employeeCurrentGrants(tx,a,E.view).as('g'),function(){this.on('g.user_id','=','p.user_id').andOn('g.location_id','=','p.branch_id');})
 .select('p.id','p.user_id','p.branch_id','p.active','p.version','u.name','u.name_key','u.mobile_display','u.role_name','u.account_active','u.role_active','u.portal_granted','b.name as branch_name','b.active as branch_active',tx.raw('g.user_id IS NOT NULL AS grant_current'));
}
function view(r:Projection,a:AuthorizedIdentity,detail=false){
 return {id:r.id,userId:r.user_id,name:r.name,mobileDisplay:r.mobile_display,roleName:r.role_name,branchName:r.branch_name,active:r.active,
 portalEligible:r.active&&r.branch_active&&r.account_active&&r.role_active&&r.portal_granted&&r.grant_current,
 version:String(r.version),allowedActions:[E.view,...(a.actions.includes(E.edit)&&r.account_active&&r.role_active?[E.edit]:[]),...(a.actions.includes(E.status)&&r.account_active&&r.role_active&&r.branch_active&&r.grant_current?[E.status]:[]),...(a.actions.includes(E.history)?[E.history]:[])],
 ...(detail?{branchId:r.branch_id,accountActive:r.account_active,roleActive:r.role_active}: {})};
}
async function profile(tx:Tx,a:AuthorizedIdentity,target:string,action:string):Promise<Profile>{
 const row=await tx<Profile>('employees_profile').where({id:target}).whereIn('branch_id',employeeBranches(tx,a,action).clearSelect().select('l.id')).first();
 if(!row)throw absent();return row;
}
async function writeBranch(tx:Tx,a:AuthorizedIdentity,action:string,branchId:string){
 try{return await employeeBranch(tx,a,action,branchId,true);}catch(e){if(e instanceof ApiFault&&e.status===404)throw new ApiFault(403,{code:'ACCESS_DENIED',field:'branchId',message:'You cannot assign this workplace. Select an authorized workplace.'});throw e;}
}
async function receiptAccess(tx:Tx,a:AuthorizedIdentity,action:string,op:Receipt){
 if(op.salary_permission_required)requireActions(a,E.salaryView,E.salaryManage);
 try{
  await employeeBranch(tx,a,action,op.branch_id);
  if(op.original_branch_id)await employeeBranch(tx,a,action,op.original_branch_id);
  await profile(tx,a,op.result_ref,action);
 }catch(e){if(e instanceof ApiFault&&e.status===404)throw denied();throw e;}
 return {state:'CONFIRMED' as const,resultRef:op.result_ref,resultVersion:String(op.result_version)};
}
async function previous(tx:Tx,a:AuthorizedIdentity,action:string,key:string,digest:Buffer){
 const op=await tx<Receipt>('employees_operation').where({actor_id:a.user.id,action_key:action,request_key:key}).first();
 if(!op)return;const result=await receiptAccess(tx,a,action,op);assertSamePayload(op.digest,digest);return result;
}
async function finish(tx:Tx,a:AuthorizedIdentity,action:string,key:string,digest:Buffer,r:Profile,oldBranch:string|null,changes:Record<string,unknown>,salaryRequired=false){
 await bumpPolicy(tx);
 await tx('employees_audit').insert({id:randomUUID(),actor_id:a.user.id,employee_id:r.id,branch_id:r.branch_id,event_key:action,request_key:key,redacted_changes:JSON.stringify(changes)});
 await tx('employees_operation').insert({actor_id:a.user.id,action_key:action,request_key:key,branch_id:r.branch_id,original_branch_id:oldBranch,result_ref:r.id,result_version:r.version,digest,salary_permission_required:salaryRequired});
 return {state:'CONFIRMED' as const,resultRef:r.id,resultVersion:String(r.version)};
}
async function currentSalary(tx:Tx,target:string):Promise<SalarySettings|null>{
 const row=await tx('employees_salary_revision').where({employee_id:target}).orderBy('profile_version','desc').select('base_monthly_minor','deduction_basis_points','allowed_absence_days',tx.raw("to_char(working_start,'HH24:MI') AS working_start")).first();
 return row?{baseMonthlyMinor:String(row.base_monthly_minor),deductionBasisPoints:Number(row.deduction_basis_points),workingStart:String(row.working_start),allowedAbsenceDays:Number(row.allowed_absence_days)}:null;
}
async function saveSalary(tx:Tx,a:AuthorizedIdentity,r:Profile,settings:SalarySettings){
 requireActions(a,E.salaryView,E.salaryManage);
 await tx('employees_salary_revision').insert({employee_id:r.id,profile_version:r.version,branch_id:r.branch_id,base_monthly_minor:settings.baseMonthlyMinor,deduction_basis_points:settings.deductionBasisPoints,working_start:settings.workingStart,allowed_absence_days:settings.allowedAbsenceDays,recorded_by:a.user.id});
}
export class EmployeeService{
 private readonly auth:IdentityAuthService;
 private readonly env:Readonly<Record<string,string|undefined>>;
 constructor(auth:IdentityAuthService,env:Readonly<Record<string,string|undefined>>){this.auth=auth;this.env=env;}
 async list(req:Request,input:unknown){
  const {q,limit,cursor}=pageInput(input,['branchIds','active','search','includeSummary']),search=searchText(q.search),branches=branchIds(q.branchIds),active=queryActive(q.active),keys=requireAdminKeys(this.env);
  if(q.includeSummary!==undefined&&q.includeSummary!=='true'&&q.includeSummary!=='false')throw invalid('includeSummary','Choose whether to include totals.');
  return this.auth.authorize(req.token,{actions:[E.view],interactive:true},async(tx,a)=>{
   const binding=cursorBinding(keys.cursor,a,'employees',{search,branches,active,limit}),anchor=decodeCursor(keys.cursor,binding,cursor);
   const query=base(tx,a,search);if(branches.length)query.whereIn('p.branch_id',branches);if(active!==undefined)query.where('p.active',active);
   // Aggregate the exact authorized, filtered directory before cursor pagination.
   const totals=q.includeSummary==='true'?await tx.from(query.clone().as('matching')).select(tx.raw("count(*)::text AS total,count(*) FILTER (WHERE active)::text AS active,count(*) FILTER (WHERE NOT active)::text AS inactive,count(*) FILTER (WHERE active AND branch_active AND account_active AND role_active AND portal_granted AND grant_current)::text AS portal_eligible")).first() as {total:string;active:string;inactive:string;portal_eligible:string}|undefined:undefined;
   const summary=totals?{total:Number(totals.total),active:Number(totals.active),inactive:Number(totals.inactive),portalEligible:Number(totals.portal_eligible)}:undefined;
   if(q.includeSummary==='true'&&(!summary||Object.values(summary).some(n=>!Number.isSafeInteger(n)||n<0)||summary.active+summary.inactive!==summary.total||summary.portalEligible>summary.active))throw new Error('Employee directory totals invariant');
   if(anchor)query.whereRaw('(u.name_key,p.id) > (?,?::uuid)',anchor);
   const rows=await query.orderBy('u.name_key').orderBy('p.id').limit(limit+1) as Projection[];
   const last=rows[limit-1];return {items:rows.slice(0,limit).map(r=>view(r,a)),...(summary?{summary}:{}),nextCursor:rows.length>limit&&last?encodeCursor(keys.cursor,binding,[last.name_key,last.id]):null};
  });
 }
 async portal(req:Request){
  return this.auth.authorize(req.token,{actions:['employees.portal.access'],interactive:true},async(tx,a)=>{const result=await employeePortalSelf(tx,a.user.id);if(!result)throw new ApiFault(403,{code:'ACCESS_DENIED',message:'Employee portal access is unavailable. Contact your administrator.'});return {name:a.user.display_name,branchName:result.branchName};});
 }
 async detail(req:Request,value:unknown){
  const target=id(value);return this.auth.authorize(req.token,{actions:[E.view],interactive:true},async(tx,a)=>{
   const row=await base(tx,a).where('p.id',target).first() as Projection|undefined;
   if(!row)throw absent();return {...view(row,a,true),...(a.actions.includes(E.salaryView)?{salarySettings:await currentSalary(tx,target)}:{})};
  });
 }
 async branches(req:Request,input:unknown){
  const {q,limit,cursor}=pageInput(input,['action','profileId','search']),search=searchText(q.search),action=q.action??E.view;
  if(typeof action!=='string'||!([E.view,E.create,E.edit] as readonly string[]).includes(action))throw invalid('action','Select an available employee action.');
  const target=q.profileId===undefined?undefined:id(q.profileId,'profileId');
  if((action===E.edit)!==!!target)throw invalid('profileId','Open the employee profile first.');
  const keys=requireAdminKeys(this.env);
  return this.auth.authorize(req.token,{actions:action===E.edit?[E.view,E.edit]:[action],interactive:true},async(tx,a)=>{
   const query=employeeBranches(tx,a,action,action!==E.view);
   if(target){const p=await profile(tx,a,target,E.view);query.whereNot('l.id',p.branch_id).whereIn('l.id',employeeCurrentGrants(tx,a,E.edit).where('g.user_id',p.user_id).clearSelect().select('g.location_id'));}
   if(search)query.whereRaw("lower(l.name) LIKE lower(?) ESCAPE '!'",[prefixPattern(search)]);
   const binding=cursorBinding(keys.cursor,a,'employee-branches',{action,target,search,limit}),anchor=decodeCursor(keys.cursor,binding,cursor);
   if(anchor)query.whereRaw('(lower(l.name),l.id) > (?,?::uuid)',anchor);
   const rows=await query.select(tx.raw('lower(l.name) AS name_key')).orderByRaw('lower(l.name),l.id').limit(limit+1) as {id:string;name:string;active:boolean;name_key:string}[];
   const last=rows[limit-1];return {items:rows.slice(0,limit).map(({id,name,active})=>({id,name,active})),nextCursor:rows.length>limit&&last?encodeCursor(keys.cursor,binding,[last.name_key,last.id]):null};
  });
 }
 async accounts(req:Request,input:unknown){
  const {q,limit,cursor}=pageInput(input,['branchId','search']),branchId=id(q.branchId,'branchId'),search=searchText(q.search),keys=requireAdminKeys(this.env);
  return this.auth.authorize(req.token,{actions:[E.create],interactive:true},async(tx,a)=>{
   await writeBranch(tx,a,E.create,branchId);
   const users=employeeBranchUsers(tx,a,E.create,branchId).whereNotIn('user_id',tx('employees_profile').select('user_id'));
   const query=employeeIdentityProjection(tx,a,E.create,users,search,true);
   const binding=cursorBinding(keys.cursor,a,'employee-accounts',{branchId,search,limit}),anchor=decodeCursor(keys.cursor,binding,cursor);
   if(anchor)query.whereRaw('(lower(u.display_name),u.id) > (?,?::uuid)',anchor);
   const rows=await query.orderByRaw('lower(u.display_name),u.id').limit(limit+1) as {user_id:string;name:string;name_key:string;mobile_display:string;role_name:string}[];
   const last=rows[limit-1];return {items:rows.slice(0,limit).map(r=>({id:r.user_id,name:r.name,mobileDisplay:r.mobile_display,roleName:r.role_name})),nextCursor:rows.length>limit&&last?encodeCursor(keys.cursor,binding,[last.name_key,last.user_id]):null};
  });
 }
 async create(req:Request,body:unknown){
  const x=parsed(()=>parseEmployeeCreate(body)),keys=requireAdminKeys(this.env),hash=changeDigest(keys.operation,E.create,null,x);
  return this.auth.authorize(req.token,{actions:[E.create,...(x.salarySettings?[E.salaryView,E.salaryManage]:[])],mutation:true,exclusive:true,csrf:req.csrf},async(tx,a)=>{
   const op=await previous(tx,a,E.create,x.requestKey,hash);if(op)return op;
   await writeBranch(tx,a,E.create,x.branchId);
   if(!await employeeBranchUsers(tx,a,E.create,x.branchId).where('user_id',x.userId).first())throw unavailableAccount();
   await lockEmployeeBindingAccount(tx,a,E.create,x.userId);await lockEmployeeBranches(tx,a,E.create,[x.branchId]);
   const branch=await employeeBindingBranch(tx,a,E.create,x.branchId,x.userId);
   const existing=await tx<Profile>('employees_profile').where({user_id:x.userId}).forUpdate().first();
   if(existing){try{await employeeBranch(tx,a,E.create,existing.branch_id);}catch(e){if(e instanceof ApiFault&&e.status===404)throw unavailableAccount();throw e;}throw duplicate();}
   const r={id:randomUUID(),user_id:x.userId,branch_id:x.branchId,active:true,version:'1'};
   // Unique user constraint is the final guard; exclusive shared policy lock serializes owner writes.
   await tx('employees_profile').insert({id:r.id,user_id:r.user_id,branch_id:r.branch_id,created_by:a.user.id});
   if(x.salarySettings)await saveSalary(tx,a,r,x.salarySettings);
   return finish(tx,a,E.create,x.requestKey,hash,r,null,{event:'created',branch:branch.name},!!x.salarySettings);
  });
 }
 async edit(req:Request,value:unknown,body:unknown){
  const target=id(value),x=parsed(()=>parseEmployeePatch(body)),keys=requireAdminKeys(this.env),hash=changeDigest(keys.operation,E.edit,target,x);
  return this.auth.authorize(req.token,{actions:[E.view,E.edit,...(x.salarySettings?[E.salaryView,E.salaryManage]:[])],mutation:true,exclusive:true,csrf:req.csrf},async(tx,a)=>{
   const op=await previous(tx,a,E.edit,x.requestKey,hash);if(op)return op;
   const current=await profile(tx,a,target,E.view);await writeBranch(tx,a,E.edit,x.branchId);
   await lockEmployeeBindingAccount(tx,a,E.edit,current.user_id);
   await lockEmployeeBranches(tx,a,E.edit,[current.branch_id,x.branchId]);
   const old=await employeeBranch(tx,a,E.edit,current.branch_id),branch=await employeeBindingBranch(tx,a,E.edit,x.branchId,current.user_id);
   const r=await tx<Profile>('employees_profile').where({id:target}).forUpdate().first();
   if(!r||r.branch_id!==current.branch_id||String(r.version)!==x.expectedVersion)throw stale();
   if(r.branch_id===x.branchId&&!x.salarySettings)throw invalid('branchId','Select a different assigned workplace.');
   const version=nextVersion(String(r.version));
   if(!await tx('employees_profile').where({id:target,version:r.version}).update({branch_id:x.branchId,version,updated_at:tx.fn.now()}))throw stale();
   const updated={...r,branch_id:x.branchId,version};if(x.salarySettings)await saveSalary(tx,a,updated,x.salarySettings);
   return finish(tx,a,E.edit,x.requestKey,hash,updated,r.branch_id,{event:r.branch_id===x.branchId?'profile_updated':'reassigned',branch:{before:old.name,after:branch.name}},!!x.salarySettings);
  });
 }
 async status(req:Request,value:unknown,body:unknown){
  const target=id(value),x=parsed(()=>parseEmployeeStatus(body)),keys=requireAdminKeys(this.env),hash=changeDigest(keys.operation,E.status,target,x);
  return this.auth.authorize(req.token,{actions:[E.view,E.status],mutation:true,exclusive:true,csrf:req.csrf},async(tx,a)=>{
   const op=await previous(tx,a,E.status,x.requestKey,hash);if(op)return op;
   const current=await profile(tx,a,target,E.status);
   await lockEmployeeBindingAccount(tx,a,E.status,current.user_id);
   await lockEmployeeBranches(tx,a,E.status,[current.branch_id]);
   const branch=await employeeBindingBranch(tx,a,E.status,current.branch_id,current.user_id);
   const r=await tx<Profile>('employees_profile').where({id:target}).forUpdate().first();
   if(!r||r.branch_id!==current.branch_id||String(r.version)!==x.expectedVersion)throw stale();
   if(r.active===x.active)throw invalid('active','The employee profile already has this status.');
   const version=nextVersion(String(r.version));
   if(!await tx('employees_profile').where({id:target,version:r.version}).update({active:x.active,version,updated_at:tx.fn.now()}))throw stale();
   return finish(tx,a,E.status,x.requestKey,hash,{...r,active:x.active,version},null,{event:'status_changed',branch:branch.name,active:{before:r.active,after:x.active}});
  });
 }
 async history(req:Request,value:unknown,input:unknown){
  const target=id(value),{limit,cursor}=pageInput(input),key=requireAdminKeys(this.env).cursor;
  return this.auth.authorize(req.token,{actions:[E.view,E.history],interactive:true},async(tx,a)=>{
   await profile(tx,a,target,E.history);
   const binding=cursorBinding(key,a,'employee-history',{target,limit}),anchor=decodeCursor(key,binding,cursor);
   const q=tx('employees_audit as e').join(employeeBranches(tx,a,E.history).as('b'),'b.id','e.branch_id')
    .where('e.employee_id',target).select('e.id','e.actor_id','e.event_key','e.occurred_at','e.redacted_changes','b.name as current_branch_name',tx.raw('e.occurred_at::text AS sort_at'));
   if(anchor)q.whereRaw('(e.occurred_at,e.id) < (?::timestamptz,?::uuid)',anchor);
   const rows=await q.orderBy('e.occurred_at','desc').orderBy('e.id','desc').limit(limit+1) as {id:string;actor_id:string;event_key:string;occurred_at:Date;sort_at:string;current_branch_name:string;redacted_changes:{event?:string;branch?:string|{after?:string};active?:{after?:boolean}}}[];
   const labels=await actorLabels(tx,rows.slice(0,limit).map(r=>r.actor_id));
   const items=rows.slice(0,limit).map(r=>{
    const x=r.redacted_changes,branch=typeof x.branch==='string'?x.branch:typeof x.branch?.after==='string'?x.branch.after:r.current_branch_name;
    const actionLabel=r.event_key===E.create?'Employee profile created':r.event_key===E.edit?(x.event==='profile_updated'?'Employee profile updated':'Employee workplace reassigned'):r.event_key===E.status?(x.active?.after?'Employee profile activated':'Employee profile deactivated'):r.event_key==='employees.portal.access'?'Employee portal access granted':r.event_key==='employees.portal.revoked'?'Employee portal access revoked':'Employee profile changed';
    // Do not expose old branch names from a reassignment outside current actor scope, raw audit JSON or IDs.
    return {at:new Date(r.occurred_at).toISOString(),actorDisplay:labels.get(r.actor_id)??'Authorized operator',actionLabel,summary:branch};
   });
   const last=rows.length>limit?rows[limit-1]:undefined;
   return {items,nextCursor:last?encodeCursor(key,binding,[last.sort_at,last.id]):null};
  });
 }
 async options(req:Request,input:unknown){
  const {q,limit,cursor}=pageInput(input,['branchId','search']),branchId=id(q.branchId,'branchId'),search=searchText(q.search),key=requireAdminKeys(this.env).cursor;
  return this.auth.authorize(req.token,{actions:[E.lookup],interactive:true},async(tx,a)=>{
   await employeeBranch(tx,a,E.lookup,branchId,true);
   const users=tx('employees_profile').where({branch_id:branchId,active:true}).whereIn('user_id',employeeBranchUsers(tx,a,E.lookup,branchId)).select('user_id');
   const identities=employeeIdentityProjection(tx,a,E.lookup,users,'',true);
   const query=tx('employees_profile as p').join(identities.as('u'),'u.user_id','p.user_id').where({'p.branch_id':branchId,'p.active':true}).select('p.id','u.name','u.name_key');
   if(search)query.whereRaw("u.name_key LIKE lower(?) ESCAPE '!'",[prefixPattern(search)]);
   const binding=cursorBinding(key,a,'employee-options',{branchId,search,limit}),anchor=decodeCursor(key,binding,cursor);
   if(anchor)query.whereRaw('(u.name_key,p.id) > (?,?::uuid)',anchor);
   const rows=await query.orderBy('u.name_key').orderBy('p.id').limit(limit+1) as {id:string;name:string;name_key:string}[];
   const last=rows.length>limit?rows[limit-1]:undefined;
   return {items:rows.slice(0,limit).map(({id,name})=>({id,name})),nextCursor:last?encodeCursor(key,binding,[last.name_key,last.id]):null};
  });
 }
 async operation(req:Request,key:unknown,input:unknown){
  const requestKey=id(key,'requestKey');if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).length!==1||!Object.hasOwn(input,'action'))throw invalid('action','Select a valid employee action.');
  const action=(input as {action:unknown}).action;
  if(action!==E.create&&action!==E.edit&&action!==E.status)throw invalid('action','Select a valid employee action.');
  return this.auth.authorize(req.token,{actions:action===E.create?[E.create]:[E.view,action],interactive:true},async(tx,a)=>{
   const op=await tx<Receipt>('employees_operation').where({actor_id:a.user.id,action_key:action,request_key:requestKey}).first();if(!op)throw absent();return receiptAccess(tx,a,action,op);
  });
 }
}
