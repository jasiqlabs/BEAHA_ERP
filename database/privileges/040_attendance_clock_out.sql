BEGIN;
DO $$ BEGIN
 IF current_user <> 'beaha_migrator' OR pg_has_role('beaha_app','beaha_migrator','MEMBER') OR pg_has_role('beaha_app','beaha_operator','MEMBER') OR NOT EXISTS(SELECT FROM pg_roles WHERE rolname='beaha_app' AND NOT(rolsuper OR rolcreaterole OR rolcreatedb OR rolreplication OR rolbypassrls)) THEN RAISE EXCEPTION 'Restricted application role required'; END IF;
END $$;
REVOKE ALL ON attendance_clock_out FROM PUBLIC;
GRANT SELECT ON attendance_clock_out TO beaha_app;
GRANT INSERT(mark_id,employee_id,branch_id,actor_id,business_date,captured_at,photo_id,geofence_result,settings_version) ON attendance_clock_out TO beaha_app;
GRANT INSERT(intent,clock_out_mark_id) ON attendance_file TO beaha_app;
COMMIT;
