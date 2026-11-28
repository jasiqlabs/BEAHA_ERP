import {randomUUID} from 'node:crypto';
import {ApiFault} from '../../platform/http-fault.ts';
import {IdentityAuthService,requireAdminKeys,changeDigest,assertSamePayload,invalid,denied,absent,id,stale} from '../identity/public.ts';
import type {Tx,AuthorizedIdentity} from '../identity/public.ts';
import {attendanceOwnEmployee} from '../employees/public.ts';
import {AttendanceInputError} from './attendance-input.ts';
import {parseMark,evaluateGeofence,stageUsable,localBusinessDate} from './attendance-mark-policy.ts';
import {AttendancePrivateImages,decodeSelfie,ImageFault} from './attendance-private-image.ts';
import type {PrivateImage} from './attendance-private-image.ts';

const MARK='attendance.own.mark',ACTIONS=['employees.portal.access',MARK] as const;
type Request={token:unknown;csrf?:unknown};
type Employee=Awaited<ReturnType<typeof attendanceOwnEmployee>>;
type Setting={branch_id:string;geofence_enabled:boolean;latitude:string|null;longitude:string|null;radius_m:string|null;work_start:string|null;version:string};
type Roster={employee_id:string;branch_id:string;business_date:string;scheduled:boolean;start_time:string|null};
type FileRow={id:string;actor_id:string;employee_id:string;branch_id:string;storage_ref:string;sha256:Buffer;byte_size:number;expires_at:Date;stored_at:Date|null;bound_at:Date|null;delete_claimed_at:Date|null};
type MarkRow={id:string;employee_id:string;branch_id:string;actor_id:string;business_date:string;captured_at:Date};
const unavailable=()=>new ApiFault(503,{code:'ATTENDANCE_UNAVAILABLE',message:'Selfie attendance is temporarily unavailable. Contact your administrator.'});
const fileUnavailable=()=>new ApiFault(422,{code:'SELFIE_UNAVAILABLE',field:'stageId',message:'Image unavailable. Select your own selfie again.'});
const already=()=>new ApiFault(409,{code:'ATTENDANCE_ALREADY_MARKED',message:'Attendance is already recorded for this working day. Refresh to see the confirmed record.'});
const dayChanged=()=>new ApiFault(409,{code:'WORKING_DAY_CHANGED',message:'This working day has changed. Refresh before recording attendance.'});
function imageError(error:unknown):never{
 if(error instanceof ImageFault){
  if(error.kind==='INVALID')throw invalid('selfie','Select a valid JPEG or PNG selfie, up to 5 MB.');
  if(error.kind==='BUSY')throw new ApiFault(429,{code:'SELFIE_BUSY',message:'Image processing is busy. Wait a moment and try again.'});
  throw unavailable();
 }throw error;
}
async function clock(tx:Tx):Promise<Date>{
 const r=await tx.raw('SELECT clock_timestamp() AS instant');return r.rows[0].instant as Date;
}
function confirmed(mark:MarkRow,date:string){
 return {state:'CONFIRMED' as const,resultRef:mark.id,resultDate:date,markedAt:mark.captured_at.toISOString()};
}
function settings(tx:Tx,branchId:string,lock=false){
 const q=tx<Setting>('attendance_settings').where({branch_id:branchId});
 return (lock?q.forShare():q).first();
}
function roster(tx:Tx,emp:Employee,date:string,lock=false){
 const q=tx<Roster>('attendance_roster').where({employee_id:emp.id,branch_id:emp.branchId,business_date:date});
 return (lock?q.forShare():q).first();
}
function marks(tx:Tx,emp:Employee,date:string){
 return tx<MarkRow>('attendance_mark').where({employee_id:emp.id,business_date:date});
}
function asNumber(x:string|null|undefined){return x==null?NaN:Number(x);}
function sqlCode(e:unknown){return e&&typeof e==='object'&&'code'in e?String(e.code):'';}
function constraint(e:unknown){return e&&typeof e==='object'&&'constraint'in e?String(e.constraint):'';}
async function receipt(tx:Tx,a:AuthorizedIdentity,emp:Employee,key:string,hash?:Buffer){
 const row=await tx('attendance_operation').where({actor_id:a.user.id,action_key:MARK,request_key:key,result_kind:'MARK'})
 .select('branch_id','digest','result_ref',tx.raw("to_char(result_date,'YYYY-MM-DD') AS result_date")).first() as {branch_id:string;digest:Buffer;result_ref:string;result_date:string}|undefined;
 if(!row)return null;
 if(row.branch_id!==emp.branchId)throw denied();
 if(hash)assertSamePayload(row.digest,hash);
 const mark=await tx<MarkRow>('attendance_mark').where({id:row.result_ref,actor_id:a.user.id,employee_id:emp.id,branch_id:emp.branchId}).first();
 if(!mark)throw absent();return confirmed(mark,row.result_date);
}
export class AttendanceMarkService{
 private readonly auth:IdentityAuthService;
 private readonly env:Readonly<Record<string,string|undefined>>;
 readonly images:AttendancePrivateImages;
 constructor(auth:IdentityAuthService,env:Readonly<Record<string,string|undefined>>,images=new AttendancePrivateImages(env)){this.auth=auth;this.env=env;this.images=images;}
 private async available(){try{await this.images.directory();return true;}catch(e){if(e instanceof ImageFault)return false;throw e;}}
 async context(req:Request){
  const available=await this.available();
  return this.auth.authorize(req.token,{actions:ACTIONS,interactive:true},async(tx,a)=>{
   const emp=await attendanceOwnEmployee(tx,a);
   const now=await clock(tx),date=localBusinessDate(now),policy=await settings(tx,emp.branchId),schedule=await roster(tx,emp,date),existing=await marks(tx,emp,date).first();
   return {employeeName:emp.employeeName,branchName:emp.branchName,businessDate:date,geofenceRequired:policy?.geofence_enabled??false,
    workStart:schedule?schedule.start_time:policy?.work_start??null,markState:existing?'MARKED' as const:'NOT_MARKED' as const,markedAt:existing?.captured_at.toISOString()??null,
    settingsVersion:policy?String(policy.version):'0',allowedActions:available&&!existing?[MARK]:[]};
  });
 }
 async stage(req:Request,body:unknown,contentType:unknown){
  // Authenticate before image decode; no image or filesystem work under the policy transaction.
  const expected=await this.auth.authorize(req.token,{actions:ACTIONS,mutation:true,csrf:req.csrf},async(tx,a)=>({actorId:a.user.id,...await attendanceOwnEmployee(tx,a)}));
  if(!await this.available())throw unavailable();
  if(!Buffer.isBuffer(body))throw invalid('selfie','Select a valid JPEG or PNG selfie, up to 5 MB.');
  let image:PrivateImage;try{image=await decodeSelfie(body,contentType);}catch(e){imageError(e);}
  const stageId=randomUUID(),storageRef=this.images.newRef();
  const expiresAt=await this.auth.authorize(req.token,{actions:ACTIONS,mutation:true,csrf:req.csrf},async(tx,a)=>{
   const emp=await attendanceOwnEmployee(tx,a,true);
   if(a.user.id!==expected.actorId||emp.id!==expected.id||emp.branchId!==expected.branchId)throw denied();
   const now=await clock(tx),day=localBusinessDate(now);
   if(await marks(tx,emp,day).first('id'))throw already();
   const n=await tx('attendance_file').where({actor_id:a.user.id}).whereNull('bound_at').whereNull('deleted_at').where('expires_at','>',now).count('* as n').first();
   if(Number(n?.n??0)>=5)throw new ApiFault(429,{code:'SELFIE_STAGE_LIMIT',message:'Too many pending selfies. Use your selected image or wait before trying again.'});
   const expires=new Date(now.getTime()+30*60*1000);
   await tx('attendance_file').insert({id:stageId,actor_id:a.user.id,employee_id:emp.id,branch_id:emp.branchId,storage_ref:storageRef,sha256:image.sha256,content_type:image.contentType,byte_size:image.bytes.length,created_at:now,expires_at:expires});
   return expires;
  });
  try{await this.images.write(storageRef,image.bytes);}catch(e){imageError(e);}
  // Only reveal the unguessable token after durable storage and a second authorization.
  // If finalization fails after slow storage I/O, the token was never exposed and no mark can bind it.
  // Remove the unexposed bytes even if an expiry sweep already closed the reservation.
  try{await this.auth.authorize(req.token,{actions:ACTIONS,mutation:true,csrf:req.csrf},async(tx,a)=>{
   const emp=await attendanceOwnEmployee(tx,a,true);
   if(a.user.id!==expected.actorId||emp.id!==expected.id||emp.branchId!==expected.branchId)throw denied();
   const row=await tx<FileRow>('attendance_file').where({id:stageId,actor_id:a.user.id,employee_id:emp.id,branch_id:emp.branchId}).forUpdate().first();
   const now=await clock(tx);
   if(!row||row.stored_at||!stageUsable({actorId:row.actor_id,employeeId:row.employee_id,branchId:row.branch_id,expiresAt:row.expires_at,boundAt:row.bound_at,deleteClaimedAt:row.delete_claimed_at},{actorId:a.user.id,employeeId:emp.id,branchId:emp.branchId},now))throw fileUnavailable();
   const n=await tx('attendance_file').where({id:stageId}).whereNull('stored_at').whereNull('delete_claimed_at').update({stored_at:now});if(n!==1)throw fileUnavailable();
  });}catch(e){
   try{await this.images.remove(storageRef);}catch{console.error(JSON.stringify({category:'ATTENDANCE_UNEXPOSED_STAGE_CLEANUP_UNAVAILABLE'}));}
   throw e;
  }
  return {stageId,expiresAt:expiresAt.toISOString()};
 }
 async mark(req:Request,body:unknown){
  let input:ReturnType<typeof parseMark>;try{input=parseMark(body);}catch(e){if(e instanceof AttendanceInputError)throw invalid(e.field,e.message);throw e;}
  const x=input,hash=changeDigest(requireAdminKeys(this.env).operation,MARK,null,x);
  // Privacy/volume activation gates new marks; confirmed receipt remains recoverable after disable.
  const available=await this.available();
  // Confirm durable bytes outside the transaction; an unexpired stage cannot be
  // removed by the cleanup worker. Recheck owner/expiry/binding in the write transaction.
  const preflight=await this.auth.authorize(req.token,{actions:ACTIONS,mutation:true,csrf:req.csrf},async(tx,a)=>{
   const emp=await attendanceOwnEmployee(tx,a,true),old=await receipt(tx,a,emp,x.requestKey,hash);if(old)return {old} as const;
   if(!available)throw unavailable();
   const row=await tx<FileRow>('attendance_file').where({id:x.stageId,actor_id:a.user.id,employee_id:emp.id,branch_id:emp.branchId}).first();
   const now=await clock(tx);if(localBusinessDate(now)!==x.expectedBusinessDate)throw dayChanged();
   if(await marks(tx,emp,x.expectedBusinessDate).first('id'))throw already();
   if(!row||!row.stored_at||!stageUsable({actorId:row.actor_id,employeeId:row.employee_id,branchId:row.branch_id,expiresAt:row.expires_at,boundAt:row.bound_at,deleteClaimedAt:row.delete_claimed_at},{actorId:a.user.id,employeeId:emp.id,branchId:emp.branchId},now))throw fileUnavailable();
   return {row} as const;
  });
  if('old' in preflight&&preflight.old)return preflight.old;
  if(!preflight.row)throw fileUnavailable();
  try{await this.images.read(preflight.row.storage_ref,preflight.row.byte_size,preflight.row.sha256);}catch(e){if(e instanceof ImageFault)throw fileUnavailable();throw e;}
  try{return await this.auth.authorize(req.token,{actions:ACTIONS,mutation:true,csrf:req.csrf},async(tx,a)=>{
   const emp=await attendanceOwnEmployee(tx,a,true),old=await receipt(tx,a,emp,x.requestKey,hash);if(old)return old;
   if(!available)throw unavailable();
   const policy=await settings(tx,emp.branchId,true);
   if((policy?String(policy.version):'0')!==x.settingsVersion)throw stale();
   const schedule=await roster(tx,emp,x.expectedBusinessDate,true);
   const stage=await tx<FileRow>('attendance_file').where({id:x.stageId,actor_id:a.user.id,employee_id:emp.id,branch_id:emp.branchId}).forUpdate().first();
   const now=await clock(tx),date=localBusinessDate(now);
   if(date!==x.expectedBusinessDate)throw dayChanged();
   if(await marks(tx,emp,date).first('id'))throw already();
   if(!stage||!stage.stored_at||!stageUsable({actorId:stage.actor_id,employeeId:stage.employee_id,branchId:stage.branch_id,expiresAt:stage.expires_at,boundAt:stage.bound_at,deleteClaimedAt:stage.delete_claimed_at},{actorId:a.user.id,employeeId:emp.id,branchId:emp.branchId},now))throw fileUnavailable();
   const result=evaluateGeofence(policy?.geofence_enabled??false,policy?{latitude:asNumber(policy.latitude),longitude:asNumber(policy.longitude),radiusM:asNumber(policy.radius_m)}:null,x.geo);
   if(result==='INVALID_CONFIGURATION')throw unavailable();
   if(result==='LOCATION_REQUIRED')throw invalid('geo','Enable location access and try again.');
   if(result==='OUTSIDE_OR_INACCURATE')throw invalid('geo','Move closer to the permitted workplace or improve location accuracy.');
   const mark:MarkRow={id:randomUUID(),employee_id:emp.id,branch_id:emp.branchId,actor_id:a.user.id,business_date:date,captured_at:now};
   const n=await tx('attendance_file').where({id:stage.id}).whereNotNull('stored_at').whereNull('bound_at').whereNull('delete_claimed_at').update({bound_at:now});if(n!==1)throw fileUnavailable();
   await tx('attendance_mark').insert({...mark,business_date:date,photo_id:stage.id,geofence_result:result,settings_version:policy?.version??null,roster_scheduled:schedule?.scheduled??null,work_start_snapshot:schedule?schedule.start_time:policy?.work_start??null});
   await tx('attendance_audit').insert({id:randomUUID(),actor_id:a.user.id,branch_id:emp.branchId,event_key:MARK,target_ref:mark.id,request_key:x.requestKey,safe_changes:JSON.stringify({businessDate:date,geofenceResult:result,settingsVersion:x.settingsVersion,policyVersion:a.policyVersion})});
   await tx('attendance_operation').insert({actor_id:a.user.id,action_key:MARK,request_key:x.requestKey,branch_id:emp.branchId,digest:hash,result_kind:'MARK',result_ref:mark.id,result_date:date,result_version:null});
   return confirmed(mark,date);
  });}catch(e){
   if(sqlCode(e)==='23505'&&constraint(e)==='attendance_mark_employee_id_business_date_unique')throw already();
   if(sqlCode(e)==='23505'&&constraint(e)==='attendance_operation_pkey'){
    return this.auth.authorize(req.token,{actions:ACTIONS,interactive:true},async(tx,a)=>{const emp=await attendanceOwnEmployee(tx,a),r=await receipt(tx,a,emp,x.requestKey,hash);if(!r)throw stale();return r;});
   }throw e;
  }
 }
 async operation(req:Request,key:unknown){
  const ref=id(key,'requestKey');
  return this.auth.authorize(req.token,{actions:ACTIONS,interactive:true},async(tx,a)=>{const emp=await attendanceOwnEmployee(tx,a),r=await receipt(tx,a,emp,ref);if(!r)throw absent();return r;});
 }
}
