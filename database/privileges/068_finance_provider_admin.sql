BEGIN;
DO $$ BEGIN
 IF current_user <> 'beaha_migrator' OR pg_has_role('beaha_app','beaha_migrator','MEMBER') OR pg_has_role('beaha_app','beaha_operator','MEMBER')
 OR NOT EXISTS(SELECT FROM pg_roles WHERE rolname='beaha_app' AND NOT(rolsuper OR rolcreaterole OR rolcreatedb OR rolreplication OR rolbypassrls))
 THEN RAISE EXCEPTION 'Restricted application role required'; END IF;
END $$;
REVOKE ALL ON finance_provider,finance_provider_revision,finance_provider_operation FROM PUBLIC,beaha_app;
GRANT SELECT ON finance_provider,finance_provider_revision,finance_provider_operation TO beaha_app;
GRANT INSERT(id,code,current_revision) ON finance_provider TO beaha_app;
GRANT UPDATE(current_revision) ON finance_provider TO beaha_app;
GRANT INSERT(provider_id,revision,name,status,format_labels,layout_rules,created_by) ON finance_provider_revision TO beaha_app;
GRANT INSERT(actor_id,action_key,request_key,provider_id,result_revision,payload_digest,event) ON finance_provider_operation TO beaha_app;
COMMIT;
