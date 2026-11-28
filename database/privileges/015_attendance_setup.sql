-- BE-04 US-001: apply only as authorized migration owner after 015.
BEGIN;
DO $$ BEGIN
 IF current_user <> 'beaha_migrator' OR pg_has_role('beaha_app','beaha_migrator','MEMBER') OR pg_has_role('beaha_app','beaha_operator','MEMBER')
 OR NOT EXISTS (SELECT FROM pg_roles WHERE rolname='beaha_app' AND NOT(rolsuper OR rolcreaterole OR rolcreatedb OR rolreplication OR rolbypassrls))
 THEN RAISE EXCEPTION 'Restricted application role required'; END IF;
END $$;
REVOKE ALL ON attendance_settings,attendance_roster,attendance_operation,attendance_audit FROM PUBLIC;
GRANT SELECT ON attendance_settings,attendance_roster,attendance_operation,attendance_audit TO beaha_app;
GRANT INSERT(branch_id,geofence_enabled,latitude,longitude,radius_m,work_start) ON attendance_settings TO beaha_app;
GRANT UPDATE(geofence_enabled,latitude,longitude,radius_m,work_start,version,updated_at) ON attendance_settings TO beaha_app;
GRANT INSERT(employee_id,business_date,branch_id,scheduled,start_time,updated_by) ON attendance_roster TO beaha_app;
REVOKE UPDATE(branch_id) ON attendance_roster FROM beaha_app;
GRANT UPDATE(scheduled,start_time,version,updated_by) ON attendance_roster TO beaha_app;
GRANT INSERT(actor_id,action_key,request_key,branch_id,digest,result_kind,result_ref,result_date,result_version) ON attendance_operation TO beaha_app;
GRANT INSERT(id,actor_id,branch_id,event_key,target_ref,request_key,safe_changes) ON attendance_audit TO beaha_app;
COMMIT;
