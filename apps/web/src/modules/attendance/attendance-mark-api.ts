import type {AttendanceMarkContext,AttendanceMarkInput,AttendanceMarkResult,AttendanceSelfieStage} from '@beaha/contracts';
import {RequestFault} from '../../shared/api.ts';
import {record,string,boolean,array,bad,read,write,params,segment} from '../identity/admin-api.ts';
export const OWN_MARK='attendance.own.mark';
export const SELFIE_MAX=5*1024*1024;
export function selfieRef(v:unknown){const s=string(v);if(!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(s))return bad();return s;}
export function businessDate(v:unknown){const s=string(v);if(!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(s)||s.startsWith('0000')||!Number.isFinite(Date.parse(s))||new Date(s).toISOString().slice(0,10)!==s)return bad();return s;}
export function serverInstant(v:unknown){const s=string(v);if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(s)||!Number.isFinite(Date.parse(s))||new Date(s).toISOString()!==s)return bad();return s;}
export function displayBusinessDate(v:string){return new Intl.DateTimeFormat('en-IN',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(v+'T00:00:00Z'));}
export function displayAttendanceTime(v:string){return new Intl.DateTimeFormat('en-IN',{hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:true,timeZone:'Asia/Kolkata'}).format(new Date(v))+' IST';}
function revision(v:unknown){const s=string(v);if(!/^(0|[1-9][0-9]{0,18})$/.test(s)||BigInt(s)>9223372036854775807n)return bad();return s;}
function time(v:unknown){if(v===null)return null;const s=string(v);if(!/^(?:[01][0-9]|2[0-3]):[0-5][0-9](?::[0-5][0-9])?$/.test(s))return bad();return s;}
function context(v:unknown):AttendanceMarkContext{const x=record(v),state=x.markState;if(state!=='MARKED'&&state!=='NOT_MARKED')return bad();const markedAt=x.markedAt===null?null:serverInstant(x.markedAt);if((state==='MARKED')!==(markedAt!==null))return bad();return {employeeName:string(x.employeeName),branchName:string(x.branchName),businessDate:businessDate(x.businessDate),geofenceRequired:boolean(x.geofenceRequired),workStart:time(x.workStart),markState:state,markedAt,settingsVersion:revision(x.settingsVersion),allowedActions:array(x.allowedActions,string)};}
function receipt(v:unknown,date?:string):AttendanceMarkResult{const x=record(v);if(x.state!=='CONFIRMED')return bad();const resultDate=businessDate(x.resultDate),markedAt=serverInstant(x.markedAt);if(date&&resultDate!==date)return bad();const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date(markedAt));const at=(k:string)=>parts.find(p=>p.type===k)?.value;if(at('year')+'-'+at('month')+'-'+at('day')!==resultDate)return bad();return {state:'CONFIRMED',resultRef:selfieRef(x.resultRef),resultDate,markedAt};}
export function validSelfie(file:Blob){return ['image/jpeg','image/png'].includes(file.type)&&file.size>0&&file.size<=SELFIE_MAX;}
export const attendanceMarkApi={
 async context(){return context(await read('/attendance/me/context'));},
 async stage(file:Blob,csrf:string):Promise<AttendanceSelfieStage>{
  if(!validSelfie(file))throw new RequestFault(422,{code:'VALIDATION',message:'Select a valid JPEG or PNG selfie, up to 5 MB.'});
  let response:Response;try{response=await fetch('/api/v1/attendance/me/selfie',{method:'POST',credentials:'same-origin',redirect:'error',cache:'no-store',headers:{Accept:'application/json','Content-Type':file.type,'X-CSRF-Token':csrf},body:file,signal:AbortSignal.timeout(30000)});}catch{throw new RequestFault(0,{code:'NETWORK',message:'Image upload could not be confirmed. Retry selecting the image.'});}
  let value:unknown;try{value=await response.json();}catch{value=undefined;}
  if(!response.ok){const e=value&&typeof value==='object'&&'error' in value?value.error:null;throw new RequestFault(response.status,e&&typeof e==='object'&&'code'in e&&'message'in e&&typeof e.code==='string'&&typeof e.message==='string'?{code:e.code,message:e.message}:{code:'UPLOAD_UNAVAILABLE',message:'The selfie could not be uploaded. Try again.'});}
  const x=record(value);return {stageId:selfieRef(x.stageId),expiresAt:serverInstant(x.expiresAt)};
 },
 async mark(body:AttendanceMarkInput,csrf:string){return receipt(await write('/attendance/marks','POST',body,csrf),body.expectedBusinessDate);},
 async operation(key:string,action:string){if(action!==OWN_MARK)return bad();return receipt(await read('/attendance/operations/'+segment(key)+params({action})));}
};
