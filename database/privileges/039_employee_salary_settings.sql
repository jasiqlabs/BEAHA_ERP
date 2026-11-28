BEGIN;
DO $$ BEGIN
 IF current_user <> 'beaha_migrator' OR pg_has_role('beaha_app','beaha_migrator','MEMBER') OR pg_has_role('beaha_app','beaha_operator','MEMBER')
 OR NOT EXISTS (SELECT FROM pg_roles WHERE rolname='beaha_app' AND NOT(rolsuper OR rolcreaterole OR rolcreatedb OR rolreplication OR rolbypassrls))
 THEN RAISE EXCEPTION 'Restricted application role required'; END IF;
END $$;
REVOKE ALL ON employees_salary_revision FROM PUBLIC;
GRANT SELECT ON employees_salary_revision TO beaha_app;
GRANT INSERT(employee_id,profile_version,branch_id,base_monthly_minor,deduction_basis_points,working_start,allowed_absence_days,recorded_by) ON employees_salary_revision TO beaha_app;
GRANT INSERT(salary_permission_required) ON employees_operation TO beaha_app;
COMMIT;
