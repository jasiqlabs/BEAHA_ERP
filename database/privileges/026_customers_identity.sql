-- BE-06 US-001: after 026, authorize only the current create/read candidate columns.
BEGIN;
DO $$ BEGIN
 IF current_user <> 'beaha_migrator' OR pg_has_role('beaha_app','beaha_migrator','MEMBER') OR pg_has_role('beaha_app','beaha_operator','MEMBER')
 OR NOT EXISTS (SELECT FROM pg_roles WHERE rolname='beaha_app' AND NOT(rolsuper OR rolcreaterole OR rolcreatedb OR rolreplication OR rolbypassrls))
 THEN RAISE EXCEPTION 'Restricted application role required'; END IF;
END $$;
REVOKE ALL ON customers_customer,customers_operation,customers_audit FROM PUBLIC;
GRANT SELECT ON customers_customer,customers_operation,customers_audit TO beaha_app;
GRANT INSERT(id,name,mobile_e164,address,created_by,created_location_id) ON customers_customer TO beaha_app;
GRANT INSERT(actor_id,action_key,request_key,payload_digest,result_ref,result_version,location_id) ON customers_operation TO beaha_app;
GRANT INSERT(id,actor_id,customer_id,context_location_id,event_key,changed_fields,request_key) ON customers_audit TO beaha_app;
COMMIT;
