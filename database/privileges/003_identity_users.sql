-- Run after 003 migration, only on approved DB as distinct migration owner.
BEGIN;
DO $$
BEGIN
 IF current_user <> 'beaha_migrator' OR pg_has_role('beaha_app','beaha_migrator','MEMBER')
 OR pg_has_role('beaha_app','beaha_operator','MEMBER') THEN RAISE EXCEPTION 'Restricted application role required'; END IF;
END $$;
REVOKE ALL ON identity_operations FROM PUBLIC;
GRANT SELECT,INSERT ON identity_operations TO beaha_app;
GRANT INSERT(id,display_name,mobile_e164,role_id,active) ON identity_users TO beaha_app;
GRANT UPDATE(display_name,mobile_e164,role_id,security_version,version,updated_at) ON identity_users TO beaha_app;
GRANT UPDATE(assignment_revision,updated_at) ON identity_roles TO beaha_app;
GRANT SELECT ON identity_audit TO beaha_app;
GRANT INSERT(id,actor_id,event_key,target_kind,target_id,changed_fields,policy_version,correlation_digest,operation_key) ON identity_audit TO beaha_app;
COMMIT;
