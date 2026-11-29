BEGIN;
DO $$ BEGIN
 IF current_user <> 'beaha_migrator' OR pg_has_role('beaha_app','beaha_migrator','MEMBER') OR pg_has_role('beaha_app','beaha_operator','MEMBER')
 OR NOT EXISTS(SELECT FROM pg_roles WHERE rolname='beaha_app' AND NOT(rolsuper OR rolcreaterole OR rolcreatedb OR rolreplication OR rolbypassrls))
 THEN RAISE EXCEPTION 'Restricted application role required'; END IF;
END $$;
REVOKE ALL ON finance_do_evidence FROM PUBLIC,beaha_app;
GRANT SELECT ON finance_do_evidence TO beaha_app;
GRANT INSERT(id,actor_id,branch_id,customer_id,provider_id,provider_revision,policy_revision,quote_digest,quote_expires_at,request_key,request_digest,do_number,fields,message_ref,source_revision,document_digest,expires_at,source_expires_at) ON finance_do_evidence TO beaha_app;
COMMIT;
