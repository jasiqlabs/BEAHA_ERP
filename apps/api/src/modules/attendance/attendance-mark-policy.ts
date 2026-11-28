import {attendanceDate,AttendanceInputError} from './attendance-input.ts';
export type Position={latitude:number;longitude:number;accuracyM:number};
export type Geofence={latitude:number;longitude:number;radiusM:number};
export type GeoResult='NOT_REQUIRED'|'WITHIN_RADIUS'|'LOCATION_REQUIRED'|'OUTSIDE_OR_INACCURATE'|'INVALID_CONFIGURATION';
function validCoordinate(value:unknown,max:number):value is number{return typeof value==='number'&&Number.isFinite(value)&&Math.abs(value)<=max;}
function validAccuracy(value:unknown):value is number{return typeof value==='number'&&Number.isFinite(value)&&value>=0;}
function fail(field:string,message:string):never{throw new AttendanceInputError(field,message);}
function exact(value:unknown,required:string[],optional:string[]=[]):Record<string,unknown>{
 if(!value||typeof value!=='object'||Array.isArray(value))return fail('request','Review the attendance details.');
 const row=value as Record<string,unknown>;
 if(required.some(k=>!Object.hasOwn(row,k))||Object.keys(row).some(k=>!required.includes(k)&&!optional.includes(k)))return fail('request','Review the attendance details.');
 return row;
}
function uuid(value:unknown,field:string):string{
 if(typeof value!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value))return fail(field,field==='stageId'?'Select your selfie again.':'Refresh and try again.');
 return value.toLowerCase();
}
export function parseMark(value:unknown){
 const row=exact(value,['stageId','expectedBusinessDate','settingsVersion','requestKey'],['geo']);
 const settingsVersion=row.settingsVersion;
 if(typeof settingsVersion!=='string'||!/^(0|[1-9][0-9]{0,18})$/.test(settingsVersion)||BigInt(settingsVersion)>9223372036854775807n)return fail('settingsVersion','Refresh attendance before recording.');
 let geo:Position|undefined;
 if(Object.hasOwn(row,'geo')){
  const g=exact(row.geo,['latitude','longitude','accuracyM']);
  if(!validCoordinate(g.latitude,90)||!validCoordinate(g.longitude,180)||!validAccuracy(g.accuracyM))return fail('geo','Enable location access and improve location accuracy.');
  geo={latitude:g.latitude,longitude:g.longitude,accuracyM:g.accuracyM};
 }
 return {stageId:uuid(row.stageId,'stageId'),expectedBusinessDate:attendanceDate(row.expectedBusinessDate),settingsVersion,requestKey:uuid(row.requestKey,'requestKey'),...(geo?{geo}:{})};
}
/** Great-circle distance, with the inverse-trigonometric input bounded against floating-point error. */
export function distanceMetres(a:Pick<Position,'latitude'|'longitude'>,b:Pick<Position,'latitude'|'longitude'>):number{
 const rad=Math.PI/180,p1=a.latitude*rad,p2=b.latitude*rad,dp=p2-p1,dl=(b.longitude-a.longitude)*rad;
 const h=Math.sin(dp/2)**2+Math.cos(p1)*Math.cos(p2)*Math.sin(dl/2)**2;
 return 2*6371000*Math.asin(Math.sqrt(Math.min(1,Math.max(0,h))));
}
export function evaluateGeofence(enabled:boolean,workplace:Geofence|null,position?:Position):GeoResult{
 if(!enabled)return 'NOT_REQUIRED';
 if(!workplace||!validCoordinate(workplace.latitude,90)||!validCoordinate(workplace.longitude,180)||!Number.isFinite(workplace.radiusM)||workplace.radiusM<=0)return 'INVALID_CONFIGURATION';
 if(!position||!validCoordinate(position.latitude,90)||!validCoordinate(position.longitude,180)||!validAccuracy(position.accuracyM))return 'LOCATION_REQUIRED';
 return distanceMetres(workplace,position)+position.accuracyM<=workplace.radiusM?'WITHIN_RADIUS':'OUTSIDE_OR_INACCURATE';
}
export function stageUsable(stage:{actorId:string;employeeId:string;branchId:string;expiresAt:Date;boundAt:Date|null;deleteClaimedAt:Date|null},actor:{actorId:string;employeeId:string;branchId:string},now:Date):boolean{
 return stage.actorId===actor.actorId&&stage.employeeId===actor.employeeId&&stage.branchId===actor.branchId&&stage.boundAt===null&&stage.deleteClaimedAt===null&&Number.isFinite(now.getTime())&&stage.expiresAt.getTime()>now.getTime();
}
export function localBusinessDate(instant:Date):string{
 // Asia/Kolkata has no daylight-saving transition in the supported modern business dates.
 const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(instant);
 const get=(key:string)=>parts.find(p=>p.type===key)?.value??'';
 return attendanceDate(get('year')+'-'+get('month')+'-'+get('day'));
}

/** Pure same-day event policy; owner/branch/day are server resolved. */
export type AttendanceIntent='CLOCK_IN'|'CLOCK_OUT';
export function attendanceEventState(intent:AttendanceIntent,mark:{id:string;branch_id:string;actor_id:string}|undefined,actor:{branchId:string;actorId:string},clockedOut:boolean){
 if(intent==='CLOCK_IN')return mark?'ALREADY_MARKED' as const:'READY' as const;
 if(!mark)return 'CLOCK_IN_REQUIRED' as const;
 if(mark.branch_id!==actor.branchId||mark.actor_id!==actor.actorId)return 'CLOCK_OUT_SCOPE_CHANGED' as const;
 return clockedOut?'ALREADY_CLOCKED_OUT' as const:'READY' as const;
}
export function eventStageMatches(stage:{intent:AttendanceIntent;clock_out_mark_id:string|null},intent:AttendanceIntent,markId:string|null){return stage.intent===intent&&(intent==='CLOCK_IN'?markId===null&&stage.clock_out_mark_id===null:markId!==null&&stage.clock_out_mark_id===markId);}
export function resolvedWorkStart(roster:{start_time:string|null}|undefined,employeeStart:string|null,branchStart:string|null){return roster?roster.start_time:employeeStart??branchStart;}
