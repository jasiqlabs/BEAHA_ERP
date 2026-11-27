-- BE-04 US-002 private stage lifecycle and immutable mark.
BEGIN;
DO $$ BEGIN
 IF current_user <> 'beaha_migrator' OR pg_has_role('beaha_app','beaha_migrator','MEMBER') OR pg_has_role('beaha_app','beaha_operator','MEMBER')
 OR NOT EXISTS (SELECT FROM pg_roles WHERE rolname='beaha_app' AND NOT(rolsuper OR rolcreaterole OR rolcreatedb OR rolreplication OR rolbypassrls))
 THEN RAISE EXCEPTION 'Restricted application role required'; END IF;
END $$;
REVOKE ALL ON attendance_file,attendance_mark FROM PUBLIC;
GRANT SELECT ON attendance_file,attendance_mark TO beaha_app;
GRANT INSERT(id,actor_id,employee_id,branch_id,storage_ref,sha256,content_type,byte_size,created_at,expires_at) ON attendance_file TO beaha_app;
GRANT UPDATE(stored_at,bound_at,delete_claimed_at,deleted_at) ON attendance_file TO beaha_app;
GRANT INSERT(id,employee_id,branch_id,business_date,captured_at,photo_id,geofence_result,settings_version,roster_scheduled,work_start_snapshot,actor_id) ON attendance_mark TO beaha_app;
COMMIT;
