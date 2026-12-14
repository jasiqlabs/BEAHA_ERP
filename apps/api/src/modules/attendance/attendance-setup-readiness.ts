import type {Knex} from 'knex';
const tables=['attendance_settings','attendance_roster','attendance_operation','attendance_audit','attendance_file','attendance_mark','attendance_clock_out','attendance_payroll_policy','attendance_payslip'];
const migrations=['015_attendance_setup.mjs','016_attendance_setup_actions.mjs','017_attendance_mark.mjs','018_attendance_mark_actions.mjs','019_attendance_history_actions.mjs','040_attendance_clock_out.mjs','041_attendance_payroll_policy.mjs','042_attendance_payroll_review.mjs','043_attendance_payslip.mjs','089_attendance_workplaces.mjs','114_automatic_roster.mjs'];
const actions=['attendance.settings.view','attendance.settings.manage','attendance.roster.view','attendance.roster.manage','attendance.own.mark','attendance.own.history','attendance.records.view','attendance.records.selfie_view','attendance.payroll_policy.view','attendance.payroll_policy.manage','attendance.payroll.view','attendance.payroll.review','attendance.payroll.issue','attendance.own.payslips'];
export async function attendanceSetupReady(db:Knex):Promise<boolean>{
 const result=await db.raw(`SELECT count(*)::int AS present,
 coalesce(bool_and(NOT pg_has_role(tableowner,'MEMBER') AND NOT has_table_privilege(format('%I.%I',schemaname,tablename),'TRUNCATE') AND has_table_privilege(format('%I.%I',schemaname,tablename),'SELECT')),false) AS restricted
 FROM pg_tables WHERE schemaname='public' AND tablename=ANY(?::text[])`,[tables]);
 const row=result.rows?.[0];if(row?.present!==tables.length||row.restricted!==true)return false;
 const installed=await db('knex_migrations').whereIn('name',migrations).select('name');
 if(!migrations.every(name=>installed.some(row=>row.name===name)))return false;
 const rights=await db.raw(`SELECT NOT has_table_privilege('public.attendance_settings','DELETE,TRUNCATE')
 AND NOT has_table_privilege('public.attendance_roster','DELETE,TRUNCATE')
 AND NOT has_table_privilege('public.attendance_audit','UPDATE,DELETE,TRUNCATE')
 AND NOT has_table_privilege('public.attendance_operation','UPDATE,DELETE,TRUNCATE')
 AND NOT has_table_privilege('public.attendance_mark','UPDATE,DELETE,TRUNCATE')
 AND NOT has_table_privilege('public.attendance_file','DELETE,TRUNCATE')
 AND NOT has_column_privilege('public.attendance_file','storage_ref','UPDATE')
 AND has_column_privilege('public.attendance_file','stored_at','UPDATE')
 AND has_column_privilege('public.attendance_file','bound_at','UPDATE')
 AND has_column_privilege('public.attendance_file','delete_claimed_at','UPDATE')
 AND has_column_privilege('public.attendance_file','deleted_at','UPDATE')
 AND has_column_privilege('public.attendance_mark','id','INSERT')
 AND has_column_privilege('public.attendance_file','id','INSERT')
 AND has_column_privilege('public.attendance_file','intent','INSERT')
 AND has_column_privilege('public.attendance_file','clock_out_mark_id','INSERT')
 AND NOT has_column_privilege('public.attendance_file','intent','UPDATE')
 AND NOT has_column_privilege('public.attendance_file','clock_out_mark_id','UPDATE')
 AND NOT has_any_column_privilege('public.attendance_clock_out','UPDATE')
 AND NOT has_table_privilege('public.attendance_clock_out','DELETE,TRUNCATE')
 AND NOT has_any_column_privilege('public.attendance_payslip','UPDATE')
 AND NOT has_table_privilege('public.attendance_payslip','DELETE,TRUNCATE')
 AND has_column_privilege('public.attendance_payslip','id','INSERT')
 AND has_column_privilege('public.attendance_payslip','review_fingerprint','INSERT')
 AND NOT has_column_privilege('public.attendance_payslip','generated_at','INSERT')
 AND NOT has_any_column_privilege('public.attendance_payroll_policy','UPDATE')
 AND NOT has_table_privilege('public.attendance_payroll_policy','DELETE,TRUNCATE')
 AND has_column_privilege('public.attendance_payroll_policy','branch_id','INSERT')
 AND has_column_privilege('public.attendance_payroll_policy','salary_revision','INSERT')
 AND has_column_privilege('public.attendance_payroll_policy','automatic_roster','INSERT')
 AND has_function_privilege(to_regprocedure('public.attendance_calendar_day(uuid,date,uuid)'),'EXECUTE')
 AND has_function_privilege(to_regprocedure('public.employees_schedule_evidence(uuid,date)'),'EXECUTE')
 AND NOT has_column_privilege('public.attendance_payroll_policy','recorded_at','INSERT')
 AND has_column_privilege('public.attendance_clock_out','mark_id','INSERT')
 AND NOT has_column_privilege('public.attendance_settings','branch_id','UPDATE')
 AND NOT has_column_privilege('public.attendance_roster','employee_id','UPDATE')
 AND NOT has_column_privilege('public.attendance_roster','branch_id','UPDATE')
 AND NOT has_column_privilege('public.attendance_roster','business_date','UPDATE')
 AND has_column_privilege('public.attendance_settings','version','UPDATE')
 AND has_column_privilege('public.attendance_roster','version','UPDATE')
 AND has_column_privilege('public.attendance_settings','branch_id','INSERT')
 AND has_column_privilege('public.attendance_roster','employee_id','INSERT')
 AND has_column_privilege('public.attendance_audit','id','INSERT')
 AND has_column_privilege('public.attendance_operation','request_key','INSERT')
 AND NOT EXISTS(SELECT 1 FROM unnest(ARRAY['attendance_settings','attendance_roster','attendance_file','attendance_mark','attendance_payroll_policy','attendance_payslip']) AS t(name) WHERE has_column_privilege('public.'||t.name,'branch_type','INSERT') OR has_column_privilege('public.'||t.name,'branch_type','UPDATE')) AS ready`);
 if(rights.rows?.[0]?.ready!==true)return false;
 const delivered=await db('identity_actions').where({delivered:true}).whereIn('action_key',actions).pluck('action_key');
 return delivered.length===actions.length;
}
