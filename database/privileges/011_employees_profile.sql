-- BE-03 US-001 candidate: apply only as the authorized migration owner after 011.
BEGIN;
DO $$ BEGIN
 IF current_user <> 'beaha_migrator' OR pg_has_role('beaha_app','beaha_migrator','MEMBER') OR pg_has_role('beaha_app','beaha_operator','MEMBER')
 OR NOT EXISTS (SELECT FROM pg_roles WHERE rolname='beaha_app' AND NOT(rolsuper OR rolcreaterole OR rolcreatedb OR rolreplication OR rolbypassrls))
 THEN RAISE EXCEPTION 'Restricted application role required'; END IF;
END $$;
REVOKE ALL ON employees_profile,employees_operation,employees_audit FROM PUBLIC;
GRANT SELECT ON employees_profile,employees_operation,employees_audit TO beaha_app;
GRANT INSERT(id,user_id,branch_id,created_by) ON employees_profile TO beaha_app;
GRANT UPDATE(branch_id,version,updated_at) ON employees_profile TO beaha_app;
GRANT INSERT(actor_id,action_key,request_key,branch_id,original_branch_id,result_ref,result_version,digest) ON employees_operation TO beaha_app;
GRANT INSERT(id,actor_id,employee_id,branch_id,event_key,request_key,redacted_changes) ON employees_audit TO beaha_app;
COMMIT;
