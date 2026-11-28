-- BE-07 US-001 core owner rights only. No future transition or photo action is enabled.
BEGIN;
DO $$ BEGIN
 IF current_user <> 'beaha_migrator' OR pg_has_role('beaha_app','beaha_migrator','MEMBER') OR pg_has_role('beaha_app','beaha_operator','MEMBER')
 OR NOT EXISTS (SELECT FROM pg_roles WHERE rolname='beaha_app' AND NOT(rolsuper OR rolcreaterole OR rolcreatedb OR rolreplication OR rolbypassrls))
 THEN RAISE EXCEPTION 'Restricted application role required'; END IF;
END $$;
REVOKE ALL ON inventory_balance,inventory_unit,inventory_imei,inventory_entry,inventory_entry_line,inventory_movement,inventory_operation,inventory_audit FROM PUBLIC;
GRANT SELECT ON inventory_balance,inventory_unit,inventory_imei,inventory_entry,inventory_entry_line,inventory_movement,inventory_operation,inventory_audit TO beaha_app;
GRANT INSERT(location_id,sku_id,available_qty) ON inventory_balance TO beaha_app;
GRANT UPDATE(available_qty,version) ON inventory_balance TO beaha_app;
GRANT INSERT(id,sku_id,base_product_id,serial_display,state,location_id) ON inventory_unit TO beaha_app;
GRANT INSERT(imei,unit_id) ON inventory_imei TO beaha_app;
GRANT INSERT(id,location_id,kind,reason,actor_id) ON inventory_entry TO beaha_app;
GRANT USAGE,SELECT ON SEQUENCE inventory_entry_number_seq TO beaha_app;
GRANT INSERT(id,entry_id,sku_id,unit_id,sku_name,unit_label,entered_qty,base_qty,numerator,denominator,family_version,sku_version) ON inventory_entry_line TO beaha_app;
GRANT INSERT(id,logical_key,source_kind,source_ref,line_ref,unit_id,sku_id,location_id,base_qty,available_delta,from_state,to_state,reason,actor_id,payload_digest) ON inventory_movement TO beaha_app;
GRANT INSERT(actor_id,action_key,request_key,location_id,payload_digest,result_ref,result_version) ON inventory_operation TO beaha_app;
GRANT INSERT(id,actor_id,action_key,location_id,source_ref,request_key,safe_changes) ON inventory_audit TO beaha_app;
COMMIT;
