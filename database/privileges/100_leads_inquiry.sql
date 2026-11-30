BEGIN;
DO $$ BEGIN
 IF current_user<>'beaha_migrator' OR pg_has_role('beaha_app','beaha_migrator','MEMBER') OR pg_has_role('beaha_app','beaha_operator','MEMBER') OR NOT EXISTS(SELECT FROM pg_roles WHERE rolname='beaha_app' AND NOT(rolsuper OR rolcreaterole OR rolcreatedb OR rolreplication OR rolbypassrls)) THEN RAISE EXCEPTION 'Restricted application role required'; END IF;
END $$;
REVOKE ALL ON leads_inquiry,leads_history,leads_operation FROM PUBLIC,beaha_app;
GRANT SELECT ON leads_inquiry,leads_history,leads_operation TO beaha_app;
GRANT INSERT(id,branch_id,customer_id,customer_name,mobile_e164,alternate_mobile_e164,inquiry_date,interest_sku_id,interest_text,interest_label_snapshot,expected_timeline,notes,created_by) ON leads_inquiry TO beaha_app;
GRANT INSERT(id,lead_id,branch_id,actor_id,action,version,prior_state,new_state,safe_changes,request_key) ON leads_history TO beaha_app;
GRANT INSERT(actor_id,action_key,request_key,branch_id,payload_digest,result_ref,result_version) ON leads_operation TO beaha_app;
COMMIT;
