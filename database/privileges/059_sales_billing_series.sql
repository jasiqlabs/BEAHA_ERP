BEGIN;
DO $$ BEGIN
 IF current_user <> 'beaha_migrator' OR pg_has_role('beaha_app','beaha_migrator','MEMBER') OR pg_has_role('beaha_app','beaha_operator','MEMBER')
 OR NOT EXISTS(SELECT FROM pg_roles WHERE rolname='beaha_app' AND NOT(rolsuper OR rolcreaterole OR rolcreatedb OR rolreplication OR rolbypassrls))
 THEN RAISE EXCEPTION 'Restricted application role required'; END IF;
END $$;
GRANT SELECT ON sales_series,sales_series_binding,sales_billing_operation,sales_billing_audit TO beaha_app;
GRANT INSERT(id,legal_scope_key,financial_year_key,classification,series_key,prefix,next_number,active,version,approved_document_policy_ref) ON sales_series TO beaha_app;
GRANT UPDATE(active,version) ON sales_series TO beaha_app;
GRANT INSERT(location_id,legal_scope_key,financial_year_key,classification,series_id,version) ON sales_series_binding TO beaha_app;
GRANT UPDATE(legal_scope_key,series_id,version) ON sales_series_binding TO beaha_app;
GRANT INSERT(actor_id,action_key,request_key,branch_id,legal_scope_key,target_kind,series_id,result_version,payload_digest) ON sales_billing_operation TO beaha_app;
GRANT INSERT(id,actor_id,action_key,request_key,redacted_changes) ON sales_billing_audit TO beaha_app;
COMMIT;
