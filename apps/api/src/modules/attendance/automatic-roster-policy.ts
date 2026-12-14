/** BE04 PAY-D02: pure dated-schedule resolution. Only trusted owner facts may enter this function. */
import {payrollMonth} from './payroll-policy.ts';

export type ScheduleValue={scheduled:boolean|null;workStart:string|null};
export type ScheduleCalendar={branchId:string;periodStart:string;activatedOn:string;weeklyOffDays:readonly number[];holidays:readonly string[]};
export type ScheduleEvidence={branchId:string;date:string;eligible:boolean;verified:boolean;employeeStart:string|null;workplaceStart:string|null};
export type ScheduleInput={branchId:string;date:string;mark?:ScheduleValue;roster?:ScheduleValue;calendar?:ScheduleCalendar|null;evidence?:ScheduleEvidence|null};
export type EffectiveSchedule=ScheduleValue&{source:'MARK'|'ROSTER'|'CALENDAR'|'UNKNOWN';reason?:'NOT_ENABLED'|'INVALID_CALENDAR'|'UNVERIFIED_EMPLOYMENT'|'START_REQUIRED'|'INVALID_FACT'};
const validDate=(v:string)=>/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
const validStart=(v:string|null)=>v!==null&&/^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(v);
const unknown=(reason:NonNullable<EffectiveSchedule['reason']>):EffectiveSchedule=>({source:'UNKNOWN',scheduled:null,workStart:null,reason});

/** Activation is explicit and must precede the first business date; no historical opt-in. */
export function validScheduleCalendar(calendar:ScheduleCalendar):boolean{
 if(!calendar.branchId||!validDate(calendar.periodStart)||!validDate(calendar.activatedOn)||calendar.activatedOn>=calendar.periodStart)return false;
 const period=payrollMonth(Number(calendar.periodStart.slice(0,4)),Number(calendar.periodStart.slice(5,7)));
 if(!period||period.first!==calendar.periodStart||!Array.isArray(calendar.weeklyOffDays)||!Array.isArray(calendar.holidays))return false;
 const weekdays=calendar.weeklyOffDays,holidays=calendar.holidays;
 return weekdays.length<=7&&Array.from(weekdays).every(d=>Number.isInteger(d)&&d>=0&&d<=6)&&new Set(weekdays).size===weekdays.length&&holidays.length<=period.dates.length&&Array.from(holidays).every(d=>validDate(d)&&d>=period.first&&d<=period.last)&&new Set(holidays).size===holidays.length;
}
/** Preserve existing mark snapshots (including null) and explicit roster decisions. Do not resolve from today's profile for an elapsed day. */
export function resolveDailySchedule(input:ScheduleInput):EffectiveSchedule{
 if(!input.branchId||!validDate(input.date))return unknown('INVALID_FACT');
 const fixed=input.mark??input.roster;
 if(fixed){
  if((fixed.scheduled!==null&&typeof fixed.scheduled!=='boolean')||(fixed.workStart!==null&&!validStart(fixed.workStart)))return unknown('INVALID_FACT');
  return {source:input.mark?'MARK':'ROSTER',scheduled:fixed.scheduled,workStart:fixed.workStart};
 }
 const calendar=input.calendar;if(!calendar)return unknown('NOT_ENABLED');
 if(!validScheduleCalendar(calendar)||calendar.branchId!==input.branchId)return unknown('INVALID_CALENDAR');
 if(input.date.slice(0,7)!==calendar.periodStart.slice(0,7))return unknown('NOT_ENABLED');
 const evidence=input.evidence;
 if(!evidence||evidence.verified!==true||evidence.eligible!==true||evidence.branchId!==input.branchId||evidence.date!==input.date)return unknown('UNVERIFIED_EMPLOYMENT');
 if(calendar.weeklyOffDays.includes(new Date(input.date+'T00:00:00Z').getUTCDay())||calendar.holidays.includes(input.date))return {source:'CALENDAR',scheduled:false,workStart:null};
 const start=evidence.employeeStart??evidence.workplaceStart;
 if(!validStart(start))return unknown('START_REQUIRED');
 return {source:'CALENDAR',scheduled:true,workStart:start};
}
