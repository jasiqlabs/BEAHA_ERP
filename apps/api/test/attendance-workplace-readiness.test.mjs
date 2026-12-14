import test from 'node:test';
import assert from 'node:assert/strict';
import {attendanceSetupReady} from '../src/modules/attendance/attendance-setup-readiness.ts';
const migrations=['015_attendance_setup.mjs','016_attendance_setup_actions.mjs','017_attendance_mark.mjs','018_attendance_mark_actions.mjs','019_attendance_history_actions.mjs','040_attendance_clock_out.mjs','041_attendance_payroll_policy.mjs','042_attendance_payroll_review.mjs','043_attendance_payslip.mjs','089_attendance_workplaces.mjs','114_automatic_roster.mjs'];
function fixture({installed=migrations,rights=true,present=9,restricted=true,delivered=true}={}){
 const calls=[];let sql=0;const db=table=>({where(){return this;},whereIn(k,v){calls.push({table,k,v});this.values=v;return this;},select:async()=>installed.map(name=>({name})),async pluck(){return delivered?this.values:[];}});
 db.raw=async(s,args)=>{calls.push({sql:s,args});return {rows:[sql++===0?{present,restricted}:{ready:rights}]};};return {db,calls};
}
test('warehouse attendance readiness requires migrations 089 and 114 and no caller type grants',async()=>{const f=fixture();assert.equal(await attendanceSetupReady(f.db),true);assert.deepEqual(f.calls.find(c=>c.table==='knex_migrations').v,migrations);const rights=f.calls.find(c=>c.sql?.includes('has_column_privilege')).sql;assert.match(rights,/branch_type','INSERT'/);assert.match(rights,/branch_type','UPDATE'/);assert.match(rights,/automatic_roster','INSERT'/);assert.match(rights,/attendance_calendar_day/);});
test('readiness rejects missing attendance migration, missing table, excessive rights or missing actions',async()=>{for(const options of [{installed:migrations.slice(0,-1)},{rights:false},{present:8},{restricted:false},{delivered:false}])assert.equal(await attendanceSetupReady(fixture(options).db),false);});

test('unmigrated database stops before checking new column and function privileges',async()=>{const f=fixture({installed:migrations.slice(0,-1)});assert.equal(await attendanceSetupReady(f.db),false);assert.equal(f.calls.filter(c=>c.sql).length,1);});
