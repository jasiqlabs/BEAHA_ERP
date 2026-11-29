BEGIN;
DO $$ BEGIN
 IF current_user <> 'beaha_migrator' OR pg_has_role('beaha_app','beaha_migrator','MEMBER') OR pg_has_role('beaha_app','beaha_operator','MEMBER')
 OR NOT EXISTS(SELECT FROM pg_roles WHERE rolname='beaha_app' AND NOT(rolsuper OR rolcreaterole OR rolcreatedb OR rolreplication OR rolbypassrls))
 THEN RAISE EXCEPTION 'Restricted application role required'; END IF;
END $$;
REVOKE ALL ON finance_do_use FROM PUBLIC,beaha_app;
GRANT SELECT ON finance_do_use TO beaha_app;
GRANT INSERT(sale_id,evidence_id,provider_id,do_number,expected_finance_minor) ON finance_do_use TO beaha_app;
GRANT INSERT(expected_finance_minor,finance_receipt_ref,finance_receipt_display,finance_receipt_template_revision) ON sales_document TO beaha_app;
COMMIT;
