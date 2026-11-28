-- BE09 US001: create/edit draft, dispatch and immutable owner evidence only.
BEGIN;
DO $$ BEGIN
 IF current_user <> 'beaha_migrator' OR pg_has_role('beaha_app','beaha_migrator','MEMBER') OR pg_has_role('beaha_app','beaha_operator','MEMBER')
 OR NOT EXISTS (SELECT FROM pg_roles WHERE rolname='beaha_app' AND NOT(rolsuper OR rolcreaterole OR rolcreatedb OR rolreplication OR rolbypassrls))
 THEN RAISE EXCEPTION 'Restricted application role required'; END IF;
END $$;
REVOKE ALL ON stock_transfers_document,stock_transfers_line,stock_transfers_unit,stock_transfers_operation,stock_transfers_history FROM PUBLIC;
GRANT SELECT ON stock_transfers_document,stock_transfers_line,stock_transfers_unit,stock_transfers_operation,stock_transfers_history TO beaha_app;
GRANT INSERT(id,source_id,source_type,destination_id,destination_type,created_by) ON stock_transfers_document TO beaha_app;
GRANT UPDATE(state,version,updated_at,dispatch_by,dispatch_at) ON stock_transfers_document TO beaha_app;
GRANT USAGE,SELECT ON SEQUENCE stock_transfers_document_number_seq TO beaha_app;
GRANT INSERT(id,stn_id,ordinal,sku_id,unit_id,entered_qty,base_qty,numerator,denominator),DELETE ON stock_transfers_line TO beaha_app;
GRANT INSERT(stn_id,line_id,unit_id),DELETE ON stock_transfers_unit TO beaha_app;
GRANT INSERT(actor_id,action_key,request_key,authorized_leg_location_id,digest,result_ref,result_version) ON stock_transfers_operation TO beaha_app;
GRANT INSERT(id,stn_id,action,actor_id,authorized_leg_location_id,version,request_key,safe_changes) ON stock_transfers_history TO beaha_app;
-- Extend BE07 physical location transition columns, no physical identity mutation.
GRANT UPDATE(location_id,transit_ref,transit_line_ref,transit_source_id,transit_destination_id) ON inventory_unit TO beaha_app;
COMMIT;
