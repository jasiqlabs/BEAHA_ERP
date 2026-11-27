-- BE-02 US-001: apply as migration owner after 007. No production execution authorized.
BEGIN;
DO $$ BEGIN
 IF current_user <> 'beaha_migrator' OR pg_has_role('beaha_app','beaha_migrator','MEMBER') OR pg_has_role('beaha_app','beaha_operator','MEMBER')
 OR NOT EXISTS (SELECT FROM pg_roles WHERE rolname='beaha_app' AND NOT(rolsuper OR rolcreaterole OR rolcreatedb OR rolreplication OR rolbypassrls))
 THEN RAISE EXCEPTION 'Restricted application role required'; END IF;
END $$;
REVOKE ALL ON locations_registration,locations_location,locations_scope_revision,locations_user_grant,locations_operation,locations_audit FROM PUBLIC;
GRANT SELECT ON locations_registration,locations_location,locations_scope_revision,locations_user_grant,locations_operation,locations_audit TO beaha_app;
GRANT INSERT(id,gstin,legal_name,registered_address,state_code,active) ON locations_registration TO beaha_app;
GRANT UPDATE(gstin,legal_name,registered_address,state_code,version,active) ON locations_registration TO beaha_app;
GRANT INSERT(id,type,name,name_key,address) ON locations_location TO beaha_app;
GRANT UPDATE(name,name_key,address,registration_id,version,updated_at) ON locations_location TO beaha_app;
GRANT INSERT(actor_id,action_key,request_key,payload_digest,result_kind,result_ref,result_version,context_refs) ON locations_operation TO beaha_app;
GRANT INSERT(id,actor_id,action_key,target_kind,target_ref,safe_changes,policy_version,request_key) ON locations_audit TO beaha_app;
COMMIT;
