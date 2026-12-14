import {noteWorkspaceChange} from '../../platform/workspace-changes.ts';
import { randomUUID } from 'node:crypto';
import { ApiFault } from '../../platform/http-fault.ts';
import { IdentityAuthService, requireAdminKeys, changeDigest, assertSamePayload, id, invalid, absent, denied, stale, nextVersion, pageInput, cursorBinding, decodeCursor, encodeCursor, searchText, prefixPattern } from '../identity/public.ts';
import type { Tx, AuthorizedIdentity } from '../identity/public.ts';
import { attendanceBranches, attendanceBranch } from '../locations/public.ts';
import { attendanceRosterProfiles, attendanceRosterTarget } from '../employees/public.ts';
import { AttendanceInputError, attendanceDate, parseAttendanceSettings, parseAttendanceRoster } from './attendance-input.ts';
import { sameAttendanceVersion, planRosterChange } from './attendance-setup-policy.ts';
import {automaticCalendarRows} from './automatic-roster-read.ts';

export const ATT=Object.freeze({settingsView:'attendance.settings.view',settingsManage:'attendance.settings.manage',rosterView:'attendance.roster.view',rosterManage:'attendance.roster.manage'});
type Action=typeof ATT.settingsManage|typeof ATT.rosterManage;
type Request={token:unknown;csrf?:unknown};
type Settings={branch_id:string;geofence_enabled:boolean;latitude:string|null;longitude:string|null;radius_m:string|null;work_start:string|null;version:string};
type Roster={employee_id:string;branch_id:string;business_date:string;scheduled:boolean;start_time:string|null;version:string};
type Receipt={actor_id:string;action_key:Action;request_key:string;branch_id:string;digest:Buffer;result_kind:'SETTINGS'|'ROSTER';result_ref:string;result_date:string|null;result_version:string};
function parsed<T>(fn:()=>T):T{try{return fn();}catch(e){if(e instanceof AttendanceInputError)throw invalid(e.field,e.message);throw e;}}
function elapsed(){return new ApiFault(409,{code:'ROSTER_ELAPSED',message:'This working day has already elapsed. Choose a current or future date.'});}
function wrongBranch(){return new ApiFault(409,{code:'ROSTER_BRANCH_CHANGED',message:'This roster cannot be changed with the current employee assignment. Review the workplace and contact your administrator.'});}
function code(e:unknown){return e&&typeof e==='object'&&'code'in e?String(e.code):'';}
function constraint(e:unknown){return e&&typeof e==='object'&&'constraint'in e?String(e.constraint):'';}
async function businessToday(tx:Tx):Promise<string>{
 const r=await tx.raw("SELECT to_char(clock_timestamp() AT TIME ZONE 'Asia/Kolkata','YYYY-MM-DD') AS today");
 return r.rows[0].today as string;
}
function decimal(value:string|null|undefined){return value==null?null:Number(value);}
function settingsView(branch:{id:string;name:string},row:Settings|undefined,actor:AuthorizedIdentity){
 return {branchId:branch.id,branchName:branch.name,geofenceEnabled:row?.geofence_enabled??false,latitude:decimal(row?.latitude),longitude:decimal(row?.longitude),radiusM:decimal(row?.radius_m),workStart:row?.work_start??null,version:row?String(row.version):'0',allowedActions:actor.actions.includes(ATT.settingsManage)?[ATT.settingsView,ATT.settingsManage]:[ATT.settingsView]};
}
function required(action:Action){return action===ATT.settingsManage?[ATT.settingsView,action]:[ATT.rosterView,action];}
function receiptQuery(tx:Tx,a:AuthorizedIdentity,action:Action,key:string){
 return tx<Receipt>('attendance_operation').where({actor_id:a.user.id,action_key:action,request_key:key}).select('actor_id','action_key','request_key','branch_id','digest','result_kind','result_ref','result_version',tx.raw("to_char(result_date,'YYYY-MM-DD') AS result_date")).first() as Promise<Receipt|undefined>;
}
async function receiptAccess(tx:Tx,a:AuthorizedIdentity,action:Action,row:Receipt){
 try{
  await attendanceBranch(tx,a,action,row.branch_id);
  if(action===ATT.rosterManage){
   const target=await attendanceRosterTarget(tx,a,action,row.result_ref);
   if(target.branchId!==row.branch_id)throw denied();
  }
 }catch(e){if(e instanceof ApiFault&&e.status===404)throw denied();throw e;}
 return {state:'CONFIRMED' as const,resultRef:row.result_ref,resultVersion:String(row.result_version),branchId:row.branch_id,resultDate:row.result_date};
}
async function previous(tx:Tx,a:AuthorizedIdentity,action:Action,key:string,digest:Buffer){
 const row=await receiptQuery(tx,a,action,key);
 if(!row)return;
 const result=await receiptAccess(tx,a,action,row);
 assertSamePayload(row.digest,digest);
 return result;
}
async function finish(tx:Tx,a:AuthorizedIdentity,action:Action,key:string,digest:Buffer,branchId:string,resultRef:string,resultDate:string|null,resultVersion:string,changes:Record<string,unknown>){
 await tx('attendance_audit').insert({id:randomUUID(),actor_id:a.user.id,branch_id:branchId,event_key:action,target_ref:resultRef,request_key:key,safe_changes:JSON.stringify({...changes,resultVersion,policyVersion:a.policyVersion})});
 await tx('attendance_operation').insert({actor_id:a.user.id,action_key:action,request_key:key,branch_id:branchId,digest,result_kind:action===ATT.settingsManage?'SETTINGS':'ROSTER',result_ref:resultRef,result_date:resultDate,result_version:resultVersion});
 noteWorkspaceChange(tx,branchId,'attendanceSetup','attendance');
 return {state:'CONFIRMED' as const,resultRef,resultVersion,branchId,resultDate};
}
export class AttendanceSetupService{
 private readonly auth:IdentityAuthService;
 private readonly env:Readonly<Record<string,string|undefined>>;
 constructor(auth:IdentityAuthService,env:Readonly<Record<string,string|undefined>>){this.auth=auth;this.env=env;}
 async branches(req:Request,input:unknown){
  const {q,limit,cursor}=pageInput(input,['purpose','search']),search=searchText(q.search);
  const action=q.purpose==='settings'?ATT.settingsView:q.purpose==='roster'?ATT.rosterView:null;
  if(!action)throw invalid('purpose','Choose an available attendance feature.');
  const keys=requireAdminKeys(this.env);
  return this.auth.authorize(req.token,{actions:[action],interactive:true},async(tx,a)=>{
   const query=attendanceBranches(tx,a,action);
   if(search)query.whereRaw("lower(l.name) LIKE lower(?) ESCAPE '!'",[prefixPattern(search)]);
   const binding=cursorBinding(keys.cursor,a,'attendance-branches',{action,search,limit}),anchor=decodeCursor(keys.cursor,binding,cursor);
   if(anchor)query.whereRaw('(lower(l.name),l.id) > (?,?::uuid)',anchor);
   const rows=await query.select(tx.raw('lower(l.name) AS name_key')).orderByRaw('lower(l.name),l.id').limit(limit+1) as {id:string;name:string;name_key:string}[];
   const last=rows[limit-1];
   return {items:rows.slice(0,limit).map(({id,name})=>({id,name})),nextCursor:rows.length>limit&&last?encodeCursor(keys.cursor,binding,[last.name_key,last.id]):null};
  });
 }
 async settings(req:Request,value:unknown){
  const branchId=id(value,'branchId');
  return this.auth.authorize(req.token,{actions:[ATT.settingsView],interactive:true},async(tx,a)=>{
   const branch=await attendanceBranch(tx,a,ATT.settingsView,branchId);
   const row=await tx<Settings>('attendance_settings').where({branch_id:branchId}).first();
   return settingsView(branch,row,a);
  });
 }
 async saveSettings(req:Request,value:unknown,body:unknown){
  const branchId=id(value,'branchId'),x=parsed(()=>parseAttendanceSettings(body)),action=ATT.settingsManage;
  const digest=changeDigest(requireAdminKeys(this.env).operation,action,branchId,x);
  return this.mutate(req,action,x.requestKey,digest,async(tx,a)=>{
   const branch=await attendanceBranch(tx,a,action,branchId,true);
   const replay=await previous(tx,a,action,x.requestKey,digest);if(replay)return replay;
   const old=await tx<Settings>('attendance_settings').where({branch_id:branchId}).forUpdate().first();
   if(!sameAttendanceVersion(old?String(old.version):null,x.expectedVersion))throw stale();
   const values={geofence_enabled:x.geofenceEnabled,latitude:x.latitude,longitude:x.longitude,radius_m:x.radiusM,work_start:x.workStart};
   const version=nextVersion(x.expectedVersion);
   if(old){const count=await tx('attendance_settings').where({branch_id:branchId,version:x.expectedVersion}).update({...values,version,updated_at:tx.fn.now()});if(count!==1)throw stale();}
   else await tx('attendance_settings').insert({branch_id:branchId,...values});
   // Do not include workplace coordinates or other location evidence in audit copy.
   return finish(tx,a,action,x.requestKey,digest,branch.id,branch.id,null,version,{geofenceEnabled:x.geofenceEnabled,workStart:x.workStart,locationPolicyChanged:!old||decimal(old.latitude)!==x.latitude||decimal(old.longitude)!==x.longitude||decimal(old.radius_m)!==x.radiusM||old.geofence_enabled!==x.geofenceEnabled});
  });
 }
 async roster(req:Request,input:unknown){
  const {q,limit,cursor}=pageInput(input,['branchId','businessDate','search']),branchId=id(q.branchId,'branchId'),date=parsed(()=>attendanceDate(q.businessDate)),search=searchText(q.search);
  const keys=requireAdminKeys(this.env);
  return this.auth.authorize(req.token,{actions:[ATT.rosterView],interactive:true},async(tx,a)=>{
   const branch=await attendanceBranch(tx,a,ATT.rosterView,branchId),today=await businessToday(tx);
   const settings=await tx<Settings>('attendance_settings').where({branch_id:branchId}).first();
   const query=attendanceRosterProfiles(tx,a,ATT.rosterView,branchId);
   const binding=cursorBinding(keys.cursor,a,'attendance-roster',{branchId,date,search,limit}),anchor=decodeCursor(keys.cursor,binding,cursor);
   if(search)query.whereRaw("lower(u.name) LIKE lower(?) ESCAPE '!'",[prefixPattern(search)]);
   if(anchor)query.whereRaw('(lower(u.name),p.id) > (?,?::uuid)',anchor);
   const profiles=await query.select(tx.raw('lower(u.name) AS name_key')).orderByRaw('lower(u.name),p.id').limit(limit+1) as {id:string;branchId:string;name:string;name_key:string}[];
   const visible=profiles.slice(0,limit),last=visible[limit-1];
   const rows=visible.length?await tx<Roster>('attendance_roster').where({branch_id:branchId,business_date:date}).whereIn('employee_id',visible.map(p=>p.id)).select('*'):[];
   const byEmployee=new Map(rows.map(row=>[row.employee_id,row]));
   const automatic=new Map((await automaticCalendarRows(tx,branchId,visible.filter(p=>!byEmployee.has(p.id)).map(p=>p.id),date,date)).map(row=>[row.employee_id,row]));
   return {branchId,branchName:branch.name,businessDate:date,today,workStart:settings?.work_start??null,
    allowedActions:a.actions.includes(ATT.rosterManage)&&date>=today?[ATT.rosterView,ATT.rosterManage]:[ATT.rosterView],
    items:visible.map(p=>{const row=byEmployee.get(p.id),derived=automatic.get(p.id);return {id:p.id,name:p.name,scheduled:row?row.scheduled:derived?.scheduled??null,startTime:row?row.start_time:derived?.start_time??null,version:row?String(row.version):'0',...(!row&&derived&&derived.scheduled!==null?{automatic:true}:{})};}),
    nextCursor:profiles.length>limit&&last?encodeCursor(keys.cursor,binding,[last.name_key,last.id]):null};
  });
 }
 async saveRoster(req:Request,query:unknown,body:unknown){
  if(!query||typeof query!=='object'||Array.isArray(query)||Object.keys(query).length!==1||!Object.hasOwn(query,'branchId'))throw invalid('branchId','Select and review the employee workplace again.');
  const reviewedBranchId=id((query as {branchId:unknown}).branchId,'branchId');
  const x=parsed(()=>parseAttendanceRoster(body)),action=ATT.rosterManage;
  const digest=changeDigest(requireAdminKeys(this.env).operation,action,x.employeeId,{...x,reviewedBranchId});
  return this.mutate(req,action,x.requestKey,digest,async(tx,a)=>{
   const target=await attendanceRosterTarget(tx,a,action,x.employeeId,true);
   if(target.branchId!==reviewedBranchId)throw wrongBranch();
   const replay=await previous(tx,a,action,x.requestKey,digest);if(replay)return replay;
   const settings=await tx<Settings>('attendance_settings').where({branch_id:target.branchId}).forShare().first();
   const old=await tx<Roster>('attendance_roster').where({employee_id:x.employeeId,business_date:x.businessDate}).forUpdate().first();
   const today=await businessToday(tx);
   const plan=planRosterChange({businessDate:x.businessDate,today,branchId:target.branchId,reviewedBranchId,scheduled:x.scheduled,startTime:x.startTime,workStart:settings?.work_start??null,expectedVersion:x.expectedVersion,existing:old?{branchId:old.branch_id,version:String(old.version)}:null});
   if(!plan.ok){if(plan.reason==='ELAPSED')throw elapsed();if(plan.reason==='BRANCH_CHANGED')throw wrongBranch();if(plan.reason==='STALE')throw stale();throw invalid('startTime','Configure a workplace working start or enter a start time for this roster.');}
   const version=nextVersion(x.expectedVersion),values={scheduled:x.scheduled,start_time:plan.startTime,updated_by:a.user.id};
   try{
    if(old){const count=await tx('attendance_roster').where({employee_id:x.employeeId,business_date:x.businessDate,branch_id:target.branchId,version:x.expectedVersion}).update({...values,version});if(count!==1)throw stale();}
    else await tx('attendance_roster').insert({employee_id:x.employeeId,business_date:x.businessDate,branch_id:target.branchId,...values});
   }catch(e){if(code(e)==='23514'&&e instanceof Error&&e.message.endsWith('Elapsed roster cannot be changed'))throw elapsed();throw e;}
   return finish(tx,a,action,x.requestKey,digest,target.branchId,x.employeeId,x.businessDate,version,{businessDate:x.businessDate,scheduled:x.scheduled,startTime:plan.startTime});
  });
 }
 private async mutate<T>(req:Request,action:Action,key:string,digest:Buffer,work:(tx:Tx,a:AuthorizedIdentity)=>Promise<T>){
  try{return await this.auth.authorize(req.token,{actions:required(action),mutation:true,csrf:req.csrf},async(tx,a)=>{
   const replay=await previous(tx,a,action,key,digest);return replay??await work(tx,a);
  });}catch(e){
   // An identical key used concurrently from different sessions may collide on the receipt PK.
   // The first transaction remains authoritative; the failed transaction is fully rolled back.
   if(code(e)==='23505'&&constraint(e)==='attendance_operation_pkey'){
    return this.auth.authorize(req.token,{actions:required(action),interactive:true},async(tx,a)=>{
     const replay=await previous(tx,a,action,key,digest);if(!replay)throw stale();return replay;
    });
   }
   throw e;
  }
 }
 async operation(req:Request,value:unknown,input:unknown){
  const key=id(value,'requestKey');
  if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).length!==1||!Object.hasOwn(input,'action'))throw invalid('action','Choose an available attendance action.');
  const action=(input as {action:unknown}).action;
  if(action!==ATT.settingsManage&&action!==ATT.rosterManage)throw invalid('action','Choose an available attendance action.');
  return this.auth.authorize(req.token,{actions:required(action),interactive:true},async(tx,a)=>{
   const row=await receiptQuery(tx,a,action,key);if(!row)throw absent();return receiptAccess(tx,a,action,row);
  });
 }
}
