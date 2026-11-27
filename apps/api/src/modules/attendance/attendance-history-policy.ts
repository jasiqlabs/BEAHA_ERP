import {attendanceDate,AttendanceInputError} from './attendance-input.ts';
export type AttendanceStatus='PRESENT'|'ABSENT'|'NOT_MARKED'|'UNKNOWN';
export const ATTENDANCE_STATUSES:readonly AttendanceStatus[]=['PRESENT','ABSENT','NOT_MARKED','UNKNOWN'];
function fail(field:string,message:string):never{throw new AttendanceInputError(field,message);}
function date(v:unknown,field:string):string{try{return attendanceDate(v);}catch{return fail(field,'Choose a valid attendance date.');}}
export function historyRange(from:unknown,to:unknown,today:string){
 const first=date(from,'from'),last=date(to,'to');
 if(first>last||last>today||(Date.parse(last)-Date.parse(first))/86400000>=31)return fail('to','Choose up to 31 calendar days, ending today or earlier.');
 return {from:first,to:last};
}
export function reportStatus(v:unknown):AttendanceStatus|undefined{
 if(v===undefined||v==='')return undefined;
 if(typeof v!=='string'||!ATTENDANCE_STATUSES.includes(v as AttendanceStatus))return fail('status','Choose an available attendance status.');
 return v as AttendanceStatus;
}
export function reportBranches(v:unknown):string[]|undefined{
 if(v===undefined)return undefined;
 if(typeof v!=='string'||!v||v.length>25*37)return fail('branchIds','Choose up to 25 authorized branches.');
 const ids=v.split(',').map(x=>x.toLowerCase());
 if(ids.length>25||new Set(ids).size!==ids.length||ids.some(x=>! /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(x)))return fail('branchIds','Choose up to 25 authorized branches.');
 return ids.sort();
}
export function attendanceStatus(marked:boolean,scheduled:boolean|null,date:string,today:string):AttendanceStatus{
 if(marked)return 'PRESENT';
 if(scheduled!==true)return 'UNKNOWN';
 return date<today?'ABSENT':date===today?'NOT_MARKED':'UNKNOWN';
}
/** Alias f is the owner's fixed fact projection. No caller-controlled SQL fragments. */
export const ATTENDANCE_STATUS_SQL="CASE WHEN f.mark_id IS NOT NULL THEN 'PRESENT' WHEN f.scheduled IS TRUE AND f.business_date < ?::date THEN 'ABSENT' WHEN f.scheduled IS TRUE AND f.business_date = ?::date THEN 'NOT_MARKED' ELSE 'UNKNOWN' END";
