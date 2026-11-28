BEGIN;
DO $$ BEGIN
 IF current_user <> 'beaha_migrator' OR pg_has_role('beaha_app','beaha_migrator','MEMBER') OR pg_has_role('beaha_app','beaha_operator','MEMBER')
 OR NOT EXISTS(SELECT FROM pg_roles WHERE rolname='beaha_app' AND NOT(rolsuper OR rolcreaterole OR rolcreatedb OR rolreplication OR rolbypassrls))
 THEN RAISE EXCEPTION 'Restricted application role required'; END IF;
END $$;
GRANT SELECT ON delivery_type,delivery_booking,delivery_photo,delivery_status_history,delivery_operation,delivery_audit TO beaha_app;
GRANT INSERT(id,name,active,version) ON delivery_type TO beaha_app;
GRANT UPDATE(name,active,version) ON delivery_type TO beaha_app;
GRANT INSERT(id,branch_id,customer_id,customer_name,mobile_e164,address,delivery_date,type_id,type_name_snapshot,instructions,photo_id,state,version,created_by) ON delivery_booking TO beaha_app;
GRANT UPDATE(customer_id,customer_name,mobile_e164,address,delivery_date,type_id,type_name_snapshot,instructions,photo_id,version,updated_at) ON delivery_booking TO beaha_app;
GRANT USAGE ON SEQUENCE delivery_booking_number_seq TO beaha_app;
GRANT INSERT(id,actor_id,branch_id,storage_ref,content_sha256,content_type,byte_size,expires_at) ON delivery_photo TO beaha_app;
GRANT UPDATE(stored_at,bound_at,bound_booking_id,deletion_claimed_at,deleted_at,cleanup_lease_until,cleanup_lease_key) ON delivery_photo TO beaha_app;
GRANT INSERT(id,booking_id,from_state,to_state,actor_id) ON delivery_status_history TO beaha_app;
GRANT INSERT(actor_id,action_key,request_key,branch_id,payload_digest,booking_id,type_id,result_version) ON delivery_operation TO beaha_app;
GRANT INSERT(id,actor_id,action_key,target_kind,target_ref,branch_id,request_key,redacted_changes) ON delivery_audit TO beaha_app;
COMMIT;
