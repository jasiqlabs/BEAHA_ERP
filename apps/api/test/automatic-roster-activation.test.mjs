import test from 'node:test';
import assert from 'node:assert/strict';
import {parsePayrollPolicy} from '../src/modules/attendance/payroll-policy.ts';
import {automaticCalendarEditable,canChangeAutomaticCalendar} from '../src/modules/attendance/automatic-roster-activation.ts';
import {automaticCalendarRows} from '../src/modules/attendance/automatic-roster-read.ts';

const policy={deductionBase:'MONTHLY',weeklyOffDays:[0],holidays:['2027-01-26'],lateDeduction:false,graceMinutes:0,missingClockOut:'IGNORE',partialMonth:'CALENDAR_DAYS',salaryRevision:'START'};
const automatic={...policy,automaticRoster:true},first='2027-01-01';

test('legacy policy and false opt-in have byte-equivalent normalized shape',()=>{
 assert.deepEqual(parsePayrollPolicy(policy,2027,1),policy);
 assert.deepEqual(parsePayrollPolicy({...policy,automaticRoster:false},2027,1),policy);
 assert.deepEqual(parsePayrollPolicy(automatic,2027,1),automatic);
 for(const invalid of ['true',1,null,undefined])assert.equal(parsePayrollPolicy({...policy,automaticRoster:invalid},2027,1),null);
});
test('future full month may enable or change calendar; started legacy month cannot opt in',()=>{
 assert.equal(automaticCalendarEditable(first,'2026-12-31'),true);
 assert.equal(automaticCalendarEditable(first,first),false);
 assert.equal(canChangeAutomaticCalendar(first,'2026-12-31',null,automatic),true);
 assert.equal(canChangeAutomaticCalendar(first,'2026-12-31',automatic,policy),true);
 assert.equal(canChangeAutomaticCalendar(first,first,policy,automatic),false);
 assert.equal(canChangeAutomaticCalendar(first,'2027-02-01',null,automatic),false);
 assert.equal(canChangeAutomaticCalendar(first,'2027-02-01',policy,{...policy,weeklyOffDays:[1]}),true);
});
test('started automatic period freezes mode and calendar while preserving existing financial rule edits',()=>{
 for(const patch of [{automaticRoster:false},{weeklyOffDays:[1]},{holidays:[]}])assert.equal(canChangeAutomaticCalendar(first,'2027-01-10',automatic,{...automatic,...patch}),false);
 assert.equal(canChangeAutomaticCalendar(first,'2027-02-01',automatic,{...automatic,deductionBase:'DAILY'}),true);
});
test('calendar batch read keeps exact authorized employees, workplace and bounded dates',async()=>{
 const calls=[],rows=[{employee_id:'employee',branch_id:'workplace',business_date:first,scheduled:true,start_time:'09:00'}];
 const tx={raw:async(sql,bindings)=>{calls.push({sql,bindings});return {rows};}};
 assert.deepEqual(await automaticCalendarRows(tx,'workplace',[],first,first),[]);
 assert.equal(calls.length,0);
 assert.deepEqual(await automaticCalendarRows(tx,'workplace',['employee'],first,'2027-01-31'),rows);
 assert.deepEqual(calls[0].bindings,[['employee'],first,'2027-01-31','workplace','workplace']);
 assert.match(calls[0].sql,/attendance_calendar_day/);
 await assert.rejects(automaticCalendarRows(tx,'workplace',Array(51).fill('employee'),first,first));
 await assert.rejects(automaticCalendarRows(tx,'workplace',['employee'],first,'2027-02-01'));
 await assert.rejects(automaticCalendarRows(tx,'workplace',['employee'],'2027-01-02',first));
 assert.equal(calls.length,1);
});
