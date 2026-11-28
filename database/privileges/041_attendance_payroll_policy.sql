BEGIN;
DO $$ BEGIN
 IF current_user <> 'beaha_migrator' OR pg_has_role('beaha_app','beaha_migrator','MEMBER') OR pg_has_role('beaha_app','beaha_operator','MEMBER') OR NOT EXISTS(SELECT FROM pg_roles WHERE rolname='beaha_app' AND NOT(rolsuper OR rolcreaterole OR rolcreatedb OR rolreplication OR rolbypassrls)) THEN RAISE EXCEPTION 'Restricted application role required'; END IF;
END $$;
REVOKE ALL ON attendance_payroll_policy FROM PUBLIC;
GRANT SELECT ON attendance_payroll_policy TO beaha_app;
GRANT INSERT(branch_id,period_start,version,deduction_base,weekly_off_days,holidays,late_deduction,grace_minutes,missing_clock_out,partial_month,salary_revision,recorded_by) ON attendance_payroll_policy TO beaha_app;
COMMIT;
