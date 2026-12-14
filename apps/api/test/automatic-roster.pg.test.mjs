// PAY-D02 isolated SQL fixture; no permanent table, migration, real record, or production connection.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import knex from 'knex';
function installation(source){
 const sql=source.slice(source.indexOf('ALTER TABLE attendance_payroll_policy'),source.indexOf('REVOKE ALL ON FUNCTION'));
 const transformed=sql.replaceAll('CREATE FUNCTION ','CREATE FUNCTION pg_temp.').replaceAll('SET search_path=pg_catalog,public','SET search_path=pg_catalog,pg_temp,public').replaceAll('FROM employees_schedule_evidence(','FROM pg_temp.employees_schedule_evidence(');
 const statements=[transformed.slice(0,transformed.indexOf('CREATE FUNCTION')).trim(),...Array.from(transformed.matchAll(/CREATE FUNCTION[\s\S]*?\$\$;/g),v=>v[0])];
 if(statements.length!==4)throw Error('Unexpected automatic-roster DDL');
 return statements;
}

const definitions=[
  "CREATE TEMP TABLE attendance_payroll_policy(branch_id uuid,period_start date,version bigint,weekly_off_days smallint[],holidays date[]) ON COMMIT DROP",
  "CREATE TEMP TABLE employees_profile(id uuid,version bigint,created_at timestamptz,user_id uuid) ON COMMIT DROP",
  "CREATE TEMP TABLE employees_audit(id uuid,employee_id uuid,branch_id uuid,event_key text,occurred_at timestamptz,redacted_changes jsonb) ON COMMIT DROP",
  "CREATE TEMP TABLE employees_salary_revision(employee_id uuid,branch_id uuid,profile_version bigint,recorded_at timestamptz,working_start time) ON COMMIT DROP",
  "CREATE TEMP TABLE attendance_audit(id uuid,branch_id uuid,event_key text,target_ref uuid,safe_changes jsonb,occurred_at timestamptz) ON COMMIT DROP",
  "CREATE TEMP TABLE locations_audit(id uuid,target_kind text,target_ref uuid,action_key text,safe_changes jsonb,occurred_at timestamptz) ON COMMIT DROP",
  "CREATE TEMP TABLE fixture_dates(day date,period date,next_period date,branch uuid,employee uuid,account uuid) ON COMMIT DROP",
  "INSERT INTO fixture_dates SELECT date_trunc('month',clock_timestamp() AT TIME ZONE 'Asia/Kolkata')::date-10,(date_trunc('month',clock_timestamp() AT TIME ZONE 'Asia/Kolkata')-interval '1 month')::date,(date_trunc('month',clock_timestamp() AT TIME ZONE 'Asia/Kolkata')+interval '1 month')::date,'00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000003'"
];
const fixtures=[
  "INSERT INTO attendance_payroll_policy SELECT branch,period,1,ARRAY[0]::smallint[],ARRAY[day+2],true FROM fixture_dates",
  "INSERT INTO employees_profile SELECT employee,1,(period-10)::timestamp AT TIME ZONE 'Asia/Kolkata',account FROM fixture_dates",
  "INSERT INTO employees_audit SELECT '00000000-0000-4000-8000-000000000011',employee,branch,'employees.create',(period-10)::timestamp AT TIME ZONE 'Asia/Kolkata','{\"event\":\"created\"}' FROM fixture_dates",
  "INSERT INTO employees_audit SELECT '00000000-0000-4000-8000-000000000012',employee,branch,'employees.portal.access',(period-9)::timestamp AT TIME ZONE 'Asia/Kolkata','{\"event\":\"portal_granted\"}' FROM fixture_dates",
  "INSERT INTO employees_salary_revision SELECT employee,branch,1,(period-10)::timestamp AT TIME ZONE 'Asia/Kolkata','09:00' FROM fixture_dates",
  "INSERT INTO attendance_audit SELECT '00000000-0000-4000-8000-000000000013',branch,'attendance.settings.manage',branch,'{\"workStart\":\"10:00\"}',(period-8)::timestamp AT TIME ZONE 'Asia/Kolkata' FROM fixture_dates",
  "CREATE TRIGGER attendance_automatic_calendar_guard BEFORE INSERT ON attendance_payroll_policy FOR EACH ROW EXECUTE FUNCTION pg_temp.attendance_freeze_automatic_calendar()",
  "SELECT 'dated_evidence' AS test, count(*)=1 AND bool_and(e.employee_start=time '09:00') AS passed FROM fixture_dates f CROSS JOIN LATERAL pg_temp.employees_schedule_evidence(f.employee,f.day) e",
  "SELECT 'calendar_working_and_weekly_off' AS test, count(*)=7 AND bool_and(c.scheduled IS NOT DISTINCT FROM (extract(dow FROM d.day)<>0 AND d.day::date<>f.day+2)) AND bool_and(CASE WHEN c.scheduled THEN c.start_time=time '09:00' ELSE c.start_time IS NULL END) AS passed FROM fixture_dates f CROSS JOIN generate_series(f.day-4,f.day+2,interval '1 day') d(day) CROSS JOIN LATERAL pg_temp.attendance_calendar_day(f.employee,d.day::date,f.branch) c",
  "SELECT 'wrong_workplace_and_legacy' AS test, NOT EXISTS(SELECT 1 FROM fixture_dates f CROSS JOIN LATERAL pg_temp.attendance_calendar_day(f.employee,f.day,'00000000-0000-4000-8000-000000000099') c) AND NOT EXISTS(SELECT 1 FROM fixture_dates f CROSS JOIN LATERAL pg_temp.attendance_calendar_day(f.employee,f.period-1,f.branch) c) AS passed",
  "INSERT INTO locations_audit SELECT '00000000-0000-4000-8000-000000000014','GRANTS',account,'locations.assign_scope',jsonb_build_object('event','grants_changed','addedRefs',jsonb_build_array(),'removedRefs',jsonb_build_array(branch)),(day+1)::timestamp AT TIME ZONE 'Asia/Kolkata' FROM fixture_dates",
  "SELECT 'grant_removal_does_not_rewrite_prior_day' AS test, EXISTS(SELECT 1 FROM fixture_dates f CROSS JOIN LATERAL pg_temp.attendance_calendar_day(f.employee,f.day,f.branch) c) AND NOT EXISTS(SELECT 1 FROM fixture_dates f CROSS JOIN LATERAL pg_temp.attendance_calendar_day(f.employee,f.day+1,f.branch) c) AS passed",
  "INSERT INTO locations_audit SELECT '00000000-0000-4000-8000-000000000015','GRANTS',account,'locations.assign_scope',jsonb_build_object('event','grants_changed','addedRefs',jsonb_build_array(branch),'removedRefs',jsonb_build_array()),(day+3)::timestamp AT TIME ZONE 'Asia/Kolkata' FROM fixture_dates",
  "SELECT 'verified_grant_reinstatement' AS test, EXISTS(SELECT 1 FROM fixture_dates f CROSS JOIN LATERAL pg_temp.attendance_calendar_day(f.employee,f.day+3,f.branch) c) AS passed",
  "INSERT INTO employees_audit SELECT '00000000-0000-4000-8000-000000000016',employee,branch,'employees.portal.revoked',(day+4)::timestamp AT TIME ZONE 'Asia/Kolkata','{\"event\":\"portal_revoked\"}' FROM fixture_dates",
  "SELECT 'portal_revocation_only_from_effective_date' AS test, EXISTS(SELECT 1 FROM fixture_dates f CROSS JOIN LATERAL pg_temp.attendance_calendar_day(f.employee,f.day+3,f.branch) c) AND NOT EXISTS(SELECT 1 FROM fixture_dates f CROSS JOIN LATERAL pg_temp.attendance_calendar_day(f.employee,f.day+4,f.branch) c) AS passed",
  "INSERT INTO attendance_payroll_policy SELECT branch,next_period,1,ARRAY[0]::smallint[],ARRAY[]::date[],true FROM fixture_dates",
  "DO $$ BEGIN BEGIN INSERT INTO attendance_payroll_policy SELECT branch,period,2,ARRAY[1]::smallint[],ARRAY[day+2],true FROM fixture_dates; RAISE EXCEPTION 'locked calendar accepted'; EXCEPTION WHEN check_violation THEN NULL; END; BEGIN INSERT INTO attendance_payroll_policy SELECT branch,(period-interval '1 month')::date,1,ARRAY[0]::smallint[],ARRAY[]::date[],true FROM fixture_dates; RAISE EXCEPTION 'historical activation accepted'; EXCEPTION WHEN check_violation THEN NULL; END; BEGIN INSERT INTO attendance_payroll_policy SELECT branch,period,2,ARRAY[0]::smallint[],ARRAY[day+2],false FROM fixture_dates; RAISE EXCEPTION 'locked mode changed'; EXCEPTION WHEN check_violation THEN NULL; END; END $$",
  "INSERT INTO attendance_payroll_policy SELECT branch,period,2,ARRAY[0]::smallint[],ARRAY[day+2],true FROM fixture_dates",
  "SELECT 'future_opt_in_and_frozen_calendar' AS test,count(*)=3 AS passed FROM attendance_payroll_policy",
  "INSERT INTO employees_audit SELECT '00000000-0000-4000-8000-000000000017',employee,branch,'employees.portal.access',(day+5)::timestamp AT TIME ZONE 'Asia/Kolkata','{\"event\":\"portal_granted\"}' FROM fixture_dates",
  "UPDATE employees_profile SET version=2",
  "INSERT INTO employees_audit SELECT '00000000-0000-4000-8000-000000000018',employee,branch,'employees.edit',(day+5)::timestamp AT TIME ZONE 'Asia/Kolkata','{\"event\":\"profile_updated\"}' FROM fixture_dates",
  "INSERT INTO employees_salary_revision SELECT employee,branch,2,(day+5)::timestamp AT TIME ZONE 'Asia/Kolkata','11:00' FROM fixture_dates",
  "SELECT 'historical_start_stable_after_salary_revision' AS test, EXISTS(SELECT 1 FROM fixture_dates f CROSS JOIN LATERAL pg_temp.employees_schedule_evidence(f.employee,f.day) e WHERE e.employee_start=time '09:00') AND EXISTS(SELECT 1 FROM fixture_dates f CROSS JOIN LATERAL pg_temp.employees_schedule_evidence(f.employee,f.day+5) e WHERE e.employee_start=time '11:00') AS passed",
  "INSERT INTO locations_audit SELECT '00000000-0000-4000-8000-000000000019','GRANTS',account,'locations.assign_scope','{\"event\":\"grants_changed\",\"removed\":[{\"name\":\"Unknown old name\"}]}'::jsonb,(day+6)::timestamp AT TIME ZONE 'Asia/Kolkata' FROM fixture_dates",
  "SELECT 'ambiguous_grant_history_never_creates_absence' AS test, NOT EXISTS(SELECT 1 FROM fixture_dates f CROSS JOIN LATERAL pg_temp.attendance_calendar_day(f.employee,f.day+6,f.branch) c) AS passed"
];
const enabled=process.env.BEAHA_ALLOW_DISPOSABLE_DB_TEST==='1';
test('PAY-D02 automatic calendar PostgreSQL rules on temporary synthetic tables',{skip:!enabled},async()=>{
 const target=new URL(process.env.BEAHA_TEST_DATABASE_URL??'invalid:');
 assert.ok(['postgresql:','postgres:'].includes(target.protocol));
 const loopback=['localhost','127.0.0.1','[::1]'].includes(target.hostname),neon=target.hostname.endsWith('.neon.tech')&&target.search==='?sslmode=verify-full';
 assert.ok(loopback&&target.search===''||neon,'Use an isolated test database.');
 assert.ok(target.pathname.startsWith('/beaha_test_')&&/^[a-z0-9_]+$/.test(target.pathname.slice('/beaha_test_'.length)),'Use a named disposable test database.');
 const db=knex({client:'pg',connection:target.toString(),pool:{min:0,max:1}});
 try{
  const source=readFileSync(new URL('../../../database/migrations/114_automatic_roster.mjs',import.meta.url),'utf8');
  await db.transaction(async tx=>{const checked=[];for(const sql of [...definitions,...installation(source),...fixtures]){const result=await tx.raw(sql);for(const row of result.rows??[])if(row.test){checked.push(row.test);assert.equal(row.passed,true,row.test);}}assert.equal(checked.length,9);});
 }finally{await db.destroy();}
});
