/** BE04 US005: pure, server-only monthly payroll calculation. No implicit policy. */
export type PayrollPolicy={deductionBase:'MONTHLY'|'DAILY';weeklyOffDays:number[];holidays:string[];lateDeduction:boolean;graceMinutes:number;missingClockOut:'IGNORE'|'BLOCK';partialMonth:'CALENDAR_DAYS'|'WORKING_DAYS';salaryRevision:'START'|'END';automaticRoster?:boolean};
export type PayrollSalary={baseMonthlyMinor:string;deductionBasisPoints:number;allowedAbsenceDays:number};
export type PayrollDay={date:string;branchId:string;scheduled:boolean|null;clockInAt:string|null;clockOutAt:string|null;workStart:string|null};
export type PayrollInput={year:number;month:number;today:string;branchId:string;employment:{eligibleFrom:string;eligibleTo:string}|null;salary:PayrollSalary|null;policy:PayrollPolicy|null;days:PayrollDay[]};
export type PayrollBlock='CONFIG_REQUIRED'|'PERIOD_NOT_CLOSED'|'EMPLOYMENT_UNVERIFIED'|'SALARY_UNCONFIGURED'|'ATTENDANCE_INCOMPLETE'|'INVALID_FACTS'|'NO_WORKING_DAYS';
const MAX_MINOR=9223372036854775807n;
const blocked=(reason:PayrollBlock)=>({state:'BLOCKED' as const,reason});
const int=(x:unknown,min:number,max:number):x is number=>typeof x==='number'&&Number.isInteger(x)&&x>=min&&x<=max;
const object=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x);
const dateValid=(x:unknown):x is string=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&!x.startsWith('0000')&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
export function payrollMonth(year:unknown,month:unknown){
 if(!int(year,1900,9998)||!int(month,1,12))return null;
 const count=new Date(Date.UTC(year,month,0)).getUTCDate(),prefix=String(year).padStart(4,'0')+'-'+String(month).padStart(2,'0')+'-';
 const dates=Array.from({length:count},(_,i)=>prefix+String(i+1).padStart(2,'0'));
 return {first:dates[0]!,last:dates[count-1]!,dates};
}
/** Normalize and strictly allowlist administrator-selectable policy before storage/use. */
export function parsePayrollPolicy(value:unknown,year:number,month:number):PayrollPolicy|null{
 const period=payrollMonth(year,month);if(!period||!object(value))return null;
 const keys=['deductionBase','weeklyOffDays','holidays','lateDeduction','graceMinutes','missingClockOut','partialMonth','salaryRevision'];
 if(keys.some(k=>!Object.hasOwn(value,k))||Object.keys(value).some(k=>!keys.includes(k)&&k!=='automaticRoster')||Object.hasOwn(value,'automaticRoster')&&typeof value.automaticRoster!=='boolean')return null;
 const {deductionBase,weeklyOffDays,holidays,lateDeduction,graceMinutes,missingClockOut,partialMonth,salaryRevision}=value;
 if(deductionBase!=='MONTHLY'&&deductionBase!=='DAILY'||missingClockOut!=='IGNORE'&&missingClockOut!=='BLOCK'||partialMonth!=='CALENDAR_DAYS'&&partialMonth!=='WORKING_DAYS'||salaryRevision!=='START'&&salaryRevision!=='END'||typeof lateDeduction!=='boolean'||!int(graceMinutes,0,1439)||!lateDeduction&&graceMinutes!==0)return null;
 if(!Array.isArray(weeklyOffDays)||weeklyOffDays.length>7||!Array.from(weeklyOffDays).every(d=>int(d,0,6))||new Set(weeklyOffDays).size!==weeklyOffDays.length)return null;
 if(!Array.isArray(holidays)||holidays.length>period.dates.length||!Array.from(holidays).every(d=>dateValid(d)&&d>=period.first&&d<=period.last)||new Set(holidays).size!==holidays.length)return null;
 return {deductionBase,weeklyOffDays:[...weeklyOffDays].sort((a,b)=>a-b),holidays:[...holidays].sort(),lateDeduction,graceMinutes,missingClockOut,partialMonth,salaryRevision,...(value.automaticRoster===true?{automaticRoster:true}:{})};
}
function salaryValid(s:unknown):s is PayrollSalary{return object(s)&&typeof s.baseMonthlyMinor==='string'&&/^(0|[1-9][0-9]{0,18})$/.test(s.baseMonthlyMinor)&&BigInt(s.baseMonthlyMinor)<=MAX_MINOR&&int(s.deductionBasisPoints,0,10000)&&int(s.allowedAbsenceDays,0,31);}
const kolkata=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
function localInstant(value:unknown,date:string){
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value))return null;
 const ms=Date.parse(value);if(!Number.isFinite(ms)||new Date(ms).toISOString()!==value)return null;
 const parts=kolkata.formatToParts(new Date(ms)),part=(key:string)=>parts.find(p=>p.type===key)?.value??'';
 if(part('year')+'-'+part('month')+'-'+part('day')!==date)return null;
 return {ms,seconds:Number(part('hour'))*3600+Number(part('minute'))*60+Number(part('second'))+(ms%1000+1000)%1000/1000};
}
function startSeconds(s:unknown){if(typeof s!=='string'||!/^(?:[01][0-9]|2[0-3]):[0-5][0-9](?::[0-5][0-9])?$/.test(s))return null;const [h,m,z=0]=s.split(':').map(Number);return h!*3600+m!*60+z;}
function halfUp(n:bigint,d:bigint){return (n+d/2n)/d;}
/** Only consume verified owner facts. This is not an API accepting employee-supplied attendance or amounts. */
export function calculatePayroll(input:PayrollInput){
 const period=payrollMonth(input.year,input.month);if(!period||!dateValid(input.today)||!input.branchId)return blocked('INVALID_FACTS');
 if(input.today<=period.last)return blocked('PERIOD_NOT_CLOSED');
 const policy=parsePayrollPolicy(input.policy,input.year,input.month);if(!policy)return blocked('CONFIG_REQUIRED');
 const e=input.employment;if(!e||!dateValid(e.eligibleFrom)||!dateValid(e.eligibleTo)||e.eligibleFrom<period.first||e.eligibleTo>period.last||e.eligibleFrom>e.eligibleTo)return blocked('EMPLOYMENT_UNVERIFIED');
 if(!salaryValid(input.salary))return blocked('SALARY_UNCONFIGURED');
 const salary=input.salary,eligible=period.dates.filter(d=>d>=e.eligibleFrom&&d<=e.eligibleTo);
 if(!Array.isArray(input.days)||input.days.length>31)return blocked('INVALID_FACTS');
 const dates=new Set(eligible),facts=new Map<string,PayrollDay>();
 for(const fact of input.days){if(!object(fact)||!dateValid(fact.date)||!dates.has(fact.date)||facts.has(fact.date)||fact.branchId!==input.branchId||fact.scheduled!==null&&typeof fact.scheduled!=='boolean')return blocked('INVALID_FACTS');facts.set(fact.date,fact);}
 if(facts.size!==eligible.length)return blocked('ATTENDANCE_INCOMPLETE');
 const calendarWorking=(d:string)=>!policy.weeklyOffDays.includes(new Date(d+'T00:00:00Z').getUTCDay())&&!policy.holidays.includes(d);
 let workingDays=0,presentDays=0,lateDays=0,fullWorkingDays=0;
 for(const d of period.dates){
  const fact=facts.get(d);if(!fact){if(calendarWorking(d))fullWorkingDays++;continue;}
  if(fact.scheduled===null&&calendarWorking(d))return blocked('ATTENDANCE_INCOMPLETE');
  const scheduled=fact.scheduled===true;
  const clockIn=fact.clockInAt===null?null:localInstant(fact.clockInAt,d),clockOut=fact.clockOutAt===null?null:localInstant(fact.clockOutAt,d);
  if(fact.clockInAt!==null&&!clockIn||fact.clockOutAt!==null&&!clockOut||clockOut&&(!clockIn||clockOut.ms<clockIn.ms)||fact.workStart!==null&&startSeconds(fact.workStart)===null)return blocked('INVALID_FACTS');
  if(!scheduled){if(clockIn||clockOut)return blocked('ATTENDANCE_INCOMPLETE');continue;}
  workingDays++;fullWorkingDays++;if(!clockIn)continue;presentDays++;
  if(policy.missingClockOut==='BLOCK'&&!clockOut)return blocked('ATTENDANCE_INCOMPLETE');
  if(policy.lateDeduction){const start=startSeconds(fact.workStart);if(start===null)return blocked('ATTENDANCE_INCOMPLETE');if(clockIn.seconds>start+policy.graceMinutes*60)lateDays++;}
 }
 if(!workingDays||!fullWorkingDays)return blocked('NO_WORKING_DAYS');
 const absentDays=workingDays-presentDays,excessAbsences=Math.max(0,absentDays-salary.allowedAbsenceDays),units=excessAbsences+lateDays,base=BigInt(salary.baseMonthlyMinor);
 const numerator=policy.partialMonth==='CALENDAR_DAYS'?eligible.length:workingDays,denominator=policy.partialMonth==='CALENDAR_DAYS'?period.dates.length:fullWorkingDays;
 const gross=eligible.length===period.dates.length?base:halfUp(base*BigInt(numerator),BigInt(denominator));
 const raw=halfUp(gross*BigInt(salary.deductionBasisPoints)*BigInt(units),10000n*BigInt(policy.deductionBase==='DAILY'?workingDays:1));
 const deduction=raw>gross?gross:raw;
 return {state:'READY' as const,baseMonthlyMinor:base.toString(),grossMinor:gross.toString(),workingDays,presentDays,absentDays,allowedAbsences:salary.allowedAbsenceDays,excessAbsences,lateDays,deductionBasisPoints:salary.deductionBasisPoints,deductionMinor:deduction.toString(),netMinor:(gross-deduction).toString()};
}
