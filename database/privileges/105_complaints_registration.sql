-- Candidate US001: apply only after approved migration 105 and activation review.
BEGIN;
DO $$ BEGIN
 IF current_user<>'beaha_migrator' OR pg_has_role('beaha_app','beaha_migrator','MEMBER') OR pg_has_role('beaha_app','beaha_operator','MEMBER') OR NOT EXISTS(SELECT FROM pg_roles WHERE rolname='beaha_app' AND NOT(rolsuper OR rolcreaterole OR rolcreatedb OR rolreplication OR rolbypassrls)) THEN RAISE EXCEPTION 'Restricted application role required'; END IF;
END $$;
REVOKE ALL ON complaints_record,complaints_history,complaints_operation FROM PUBLIC,beaha_app;
GRANT SELECT ON complaints_record,complaints_history,complaints_operation TO beaha_app;
GRANT INSERT(id,branch_id,customer_id,customer_name,mobile_e164,address,sku_id,product_name,brand_name,company_name,category_name,unit_id,serial_display,imei_display,source_sale_id,complaint_kind,description,created_by) ON complaints_record TO beaha_app;
GRANT USAGE ON SEQUENCE complaints_record_number_seq TO beaha_app;
GRANT INSERT(id,complaint_id,branch_id,actor_id,action,version,request_key,safe_changes) ON complaints_history TO beaha_app;
GRANT INSERT(actor_id,action_key,request_key,branch_id,payload_digest,result_ref,result_version,lookup_required,customer_lookup_required) ON complaints_operation TO beaha_app;
COMMIT;
