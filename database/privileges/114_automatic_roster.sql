BEGIN;
DO $$ BEGIN
 IF current_user <> 'beaha_migrator' OR pg_has_role('beaha_app','beaha_migrator','MEMBER') OR pg_has_role('beaha_app','beaha_operator','MEMBER') OR NOT EXISTS(SELECT FROM pg_roles WHERE rolname='beaha_app' AND NOT(rolsuper OR rolcreaterole OR rolcreatedb OR rolreplication OR rolbypassrls)) THEN RAISE EXCEPTION 'Restricted application role required'; END IF;
END $$;
GRANT INSERT(automatic_roster) ON attendance_payroll_policy TO beaha_app;
GRANT EXECUTE ON FUNCTION employees_schedule_evidence(uuid,date),attendance_calendar_day(uuid,date,uuid) TO beaha_app;
COMMIT;
