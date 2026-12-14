import test from 'node:test';
import assert from 'node:assert/strict';
import {resolveDailySchedule,validScheduleCalendar} from '../src/modules/attendance/automatic-roster-policy.ts';
import {calculatePayroll,payrollMonth} from '../src/modules/attendance/payroll-policy.ts';
const branchId='branch-a',period=payrollMonth(2027,1),calendar={branchId,periodStart:period.first,activatedOn:'2026-12-14',weeklyOffDays:[0],holidays:['2027-01-26']};
const day='2027-01-04',evidence=(date=day)=>({branchId,date,eligible:true,verified:true,employeeStart:'09:00',workplaceStart:'10:00'});
const resolve=(changes={})=>resolveDailySchedule({branchId,date:day,calendar,evidence:evidence(),...changes});
test('automatic mode must be opted in before a full period and valid for the same workplace',()=>{
 assert.equal(validScheduleCalendar(calendar),true);
 for(const c of [{...calendar,activatedOn:period.first},{...calendar,activatedOn:'2027-02-01'},{...calendar,periodStart:'2027-01-02'},{...calendar,weeklyOffDays:[0,0]},{...calendar,holidays:['2027-02-01']},{...calendar,holidays:['2027-01-32']}])assert.equal(validScheduleCalendar(c),false);
 assert.equal(resolve({calendar:null}).scheduled,null);assert.equal(resolve({calendar:{...calendar,branchId:'other'}}).scheduled,null);
 assert.equal(resolve({date:'2026-12-31',evidence:evidence('2026-12-31')}).scheduled,null);
 assert.equal(resolve({date:'2027-02-01',evidence:evidence('2027-02-01')}).scheduled,null);
});
test('legacy confirmed mark snapshots and dated overrides retain precedence',()=>{
 const mark={scheduled:null,workStart:'09:00'},roster={scheduled:true,workStart:'11:00'};
 assert.deepEqual(resolve({mark,roster}),{source:'MARK',...mark});
 assert.deepEqual(resolve({calendar:null,roster}),{source:'ROSTER',...roster});
 assert.deepEqual(resolve({roster:{scheduled:false,workStart:null}}),{source:'ROSTER',scheduled:false,workStart:null});
 const date='2027-01-03';assert.deepEqual(resolve({date,evidence:evidence(date),roster}),{source:'ROSTER',...roster});
});
test('calendar workday uses employee start then workplace start; missing or invalid configuration is unknown',()=>{
 assert.deepEqual(resolve(),{source:'CALENDAR',scheduled:true,workStart:'09:00'});
 assert.equal(resolve({evidence:{...evidence(),employeeStart:null}}).workStart,'10:00');
 assert.equal(resolve({evidence:{...evidence(),employeeStart:null,workplaceStart:null}}).reason,'START_REQUIRED');
 assert.equal(resolve({evidence:{...evidence(),employeeStart:'24:00'}}).scheduled,null);
});
test('weekly offs and holidays do not infer absence; verified historical assignment is required',()=>{
 for(const date of ['2027-01-03','2027-01-26'])assert.deepEqual(resolve({date,evidence:evidence(date)}),{source:'CALENDAR',scheduled:false,workStart:null});
 for(const x of [null,{...evidence(),eligible:false},{...evidence(),verified:false},{...evidence(),branchId:'other'},{...evidence(),date:'2027-01-05'}])assert.equal(resolve({evidence:x}).scheduled,null);
});
const policy={deductionBase:'MONTHLY',weeklyOffDays:[0],holidays:calendar.holidays,lateDeduction:true,graceMinutes:10,missingClockOut:'BLOCK',partialMonth:'CALENDAR_DAYS',salaryRevision:'START'};
const base={year:2027,month:1,today:'2027-02-01',branchId,employment:{eligibleFrom:period.first,eligibleTo:period.last},salary:{baseMonthlyMinor:'3000000',deductionBasisPoints:1000,allowedAbsenceDays:1},policy};
const days=period.dates.map(date=>{const schedule=resolve({date,evidence:evidence(date)}),present=schedule.scheduled&&date!=='2027-01-04'&&date!=='2027-01-05';return {date,branchId,scheduled:schedule.scheduled,workStart:schedule.workStart,clockInAt:present?date+'T03:30:00.000Z':null,clockOutAt:present?date+'T12:30:00.000Z':null};});
test('automatic schedule facts reconcile exactly with equivalent manual roster in unchanged payroll calculator',()=>{
 const manual=days.map(d=>({...d,scheduled:!policy.weeklyOffDays.includes(new Date(d.date+'T00:00:00Z').getUTCDay())&&!policy.holidays.includes(d.date)}));
 const a=calculatePayroll({...base,days}),b=calculatePayroll({...base,days:manual});assert.deepEqual(a,b);assert.equal(a.state,'READY');assert.equal(a.workingDays,25);assert.equal(a.absentDays,2);assert.equal(a.excessAbsences,1);assert.equal(a.deductionMinor,'300000');assert.equal(a.netMinor,'2700000');
 const daily={...policy,deductionBase:'DAILY'};assert.deepEqual(calculatePayroll({...base,policy:daily,days}),calculatePayroll({...base,policy:daily,days:manual}));
});
test('payroll retains incomplete-data, off-day marks, missing clock-out and open-period blocks',()=>{
 const withDay=(date,changes)=>days.map(d=>d.date===date?{...d,...changes}:d);
 assert.deepEqual(calculatePayroll({...base,days:withDay(day,{scheduled:null,workStart:null})}),{state:'BLOCKED',reason:'ATTENDANCE_INCOMPLETE'});
 assert.deepEqual(calculatePayroll({...base,days:withDay('2027-01-03',{clockInAt:'2027-01-03T03:30:00.000Z'})}),{state:'BLOCKED',reason:'ATTENDANCE_INCOMPLETE'});
 assert.deepEqual(calculatePayroll({...base,days:withDay('2027-01-01',{clockOutAt:null})}),{state:'BLOCKED',reason:'ATTENDANCE_INCOMPLETE'});
 assert.deepEqual(calculatePayroll({...base,today:period.last,days}),{state:'BLOCKED',reason:'PERIOD_NOT_CLOSED'});
});
