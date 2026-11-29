BEGIN;
DO $$ BEGIN
 IF current_user <> 'beaha_migrator' OR pg_has_role('beaha_app','beaha_migrator','MEMBER') OR pg_has_role('beaha_app','beaha_operator','MEMBER')
 OR NOT EXISTS(SELECT FROM pg_roles WHERE rolname='beaha_app' AND NOT(rolsuper OR rolcreaterole OR rolcreatedb OR rolreplication OR rolbypassrls))
 THEN RAISE EXCEPTION 'Restricted application role required'; END IF;
END $$;
REVOKE ALL ON finance_invoice_email_attempt FROM PUBLIC,beaha_app;
GRANT SELECT ON finance_invoice_email_attempt TO beaha_app;
GRANT INSERT(sale_id,attempt,phase,state,actor_id) ON finance_invoice_email_attempt TO beaha_app;
GRANT UPDATE(state,attempts) ON finance_invoice_email_intent TO beaha_app;
COMMIT;
