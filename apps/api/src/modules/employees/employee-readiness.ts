import type {Knex} from 'knex';
const tables=['employees_profile','employees_operation','employees_audit','employees_salary_revision'];
const migrations=['011_employees_profile.mjs','012_employees_directory_actions.mjs','013_employee_portal.mjs','014_employee_lifecycle_actions.mjs','039_employee_salary_settings.mjs','088_employee_workplaces.mjs'];
export async function employeeReady(db:Knex):Promise<boolean>{
 const result=await db.raw(`SELECT count(*)::int AS present,
  coalesce(bool_and(NOT pg_has_role(tableowner,'MEMBER') AND NOT has_table_privilege(format('%I.%I',schemaname,tablename),'TRUNCATE') AND has_table_privilege(format('%I.%I',schemaname,tablename),'SELECT')),false) AS restricted
  FROM pg_tables WHERE schemaname='public' AND tablename=ANY(?::text[])`,[tables]);
 const row=result.rows?.[0];if(row?.present!==tables.length||row.restricted!==true)return false;
 const rights=await db.raw(`SELECT NOT has_table_privilege('public.employees_profile','DELETE,TRUNCATE')
 AND NOT has_column_privilege('public.employees_profile','id','UPDATE')
 AND NOT has_column_privilege('public.employees_profile','user_id','UPDATE')
 AND NOT has_column_privilege('public.employees_profile','branch_type','UPDATE')
 AND NOT has_column_privilege('public.employees_profile','created_at','UPDATE')
 AND NOT has_column_privilege('public.employees_profile','created_by','UPDATE')
 AND has_column_privilege('public.employees_profile','active','UPDATE')
 AND NOT has_table_privilege('public.employees_audit','UPDATE,DELETE,TRUNCATE')
 AND NOT has_table_privilege('public.employees_operation','UPDATE,DELETE,TRUNCATE')
 AND NOT has_any_column_privilege('public.employees_audit','UPDATE')
 AND NOT has_any_column_privilege('public.employees_operation','UPDATE')
 AND has_column_privilege('public.employees_profile','id','INSERT')
 AND has_column_privilege('public.employees_profile','branch_id','UPDATE')
 AND has_column_privilege('public.employees_profile','version','UPDATE')
 AND has_column_privilege('public.employees_profile','updated_at','UPDATE')
 AND has_column_privilege('public.employees_operation','request_key','INSERT')
 AND has_column_privilege('public.employees_audit','id','INSERT')
 AND NOT has_any_column_privilege('public.employees_salary_revision','UPDATE')
 AND NOT has_table_privilege('public.employees_salary_revision','DELETE,TRUNCATE')
 AND has_column_privilege('public.employees_salary_revision','base_monthly_minor','INSERT')
 AND NOT has_column_privilege('public.employees_salary_revision','recorded_at','INSERT')
 AND has_column_privilege('public.employees_operation','salary_permission_required','INSERT') AS ready`);
 if(rights.rows?.[0]?.ready!==true)return false;
 const installed=await db('knex_migrations').whereIn('name',migrations).select('name');
 if(!migrations.every(name=>installed.some(row=>row.name===name)))return false;
 const delivered=await db('identity_actions').where({delivered:true}).whereIn('action_key',['employees.view','employees.create','employees.edit','employees.portal.access','employees.change_status','employees.history','employees.lookup','employees.payroll_settings.view','employees.payroll_settings.manage']).pluck('action_key');
 return delivered.length===9;
}
