BEGIN;
DO $$ BEGIN
 IF current_user <> 'beaha_migrator' OR pg_has_role('beaha_app','beaha_migrator','MEMBER') OR pg_has_role('beaha_app','beaha_operator','MEMBER')
 OR NOT EXISTS(SELECT FROM pg_roles WHERE rolname='beaha_app' AND NOT(rolsuper OR rolcreaterole OR rolcreatedb OR rolreplication OR rolbypassrls))
 THEN RAISE EXCEPTION 'Restricted application role required'; END IF;
END $$;
REVOKE ALL ON finance_provider_source_verification FROM PUBLIC,beaha_app;
GRANT SELECT ON finance_provider_source_verification TO beaha_app;
GRANT INSERT(provider_id,revision,actor_id,request_key,payload_digest,configuration_digest,account_digest,message_ref,source_revision,document_digest) ON finance_provider_source_verification TO beaha_app;
COMMIT;
