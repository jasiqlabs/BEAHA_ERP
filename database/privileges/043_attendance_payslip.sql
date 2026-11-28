BEGIN;
DO $$ BEGIN
 IF current_user <> 'beaha_migrator' OR pg_has_role('beaha_app','beaha_migrator','MEMBER') OR pg_has_role('beaha_app','beaha_operator','MEMBER') OR NOT EXISTS(SELECT FROM pg_roles WHERE rolname='beaha_app' AND NOT(rolsuper OR rolcreaterole OR rolcreatedb OR rolreplication OR rolbypassrls)) THEN RAISE EXCEPTION 'Restricted application role required'; END IF;
END $$;
REVOKE ALL ON attendance_payslip FROM PUBLIC;
GRANT SELECT ON attendance_payslip TO beaha_app;
GRANT INSERT(id,employee_id,branch_id,period_start,policy_version,salary_profile_version,eligible_from,eligible_to,company_name,employee_name,branch_name,base_monthly_minor,gross_minor,working_days,present_days,absent_days,allowed_absences,excess_absences,late_days,deduction_basis_points,deduction_minor,net_minor,review_fingerprint,issued_by) ON attendance_payslip TO beaha_app;
COMMIT;
