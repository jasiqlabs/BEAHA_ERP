-- BE-08 US-001 draft persistence only, after migration 035.
BEGIN;

DO $$ BEGIN
 IF current_user <> 'beaha_migrator' OR pg_has_role('beaha_app','beaha_migrator','MEMBER') OR pg_has_role('beaha_app','beaha_operator','MEMBER')
 OR NOT EXISTS (SELECT FROM pg_roles WHERE rolname='beaha_app' AND NOT(rolsuper OR rolcreaterole OR rolcreatedb OR rolreplication OR rolbypassrls))
 THEN RAISE EXCEPTION 'Restricted application role required'; END IF;
END $$;
REVOKE ALL ON purchases_supplier,purchases_document,purchases_line,purchases_line_serial,purchases_payment_draft,purchases_operation,purchases_audit FROM PUBLIC;
GRANT SELECT ON purchases_supplier,purchases_document,purchases_line,purchases_line_serial,purchases_payment_draft,purchases_operation,purchases_audit TO beaha_app;
GRANT INSERT(id,name,mobile,address) ON purchases_supplier TO beaha_app;
GRANT UPDATE(name,mobile,address,active,version,updated_at) ON purchases_supplier TO beaha_app;
GRANT INSERT(id,location_id,supplier_id,supplier_invoice_display,invoice_date,created_by) ON purchases_document TO beaha_app;
GRANT UPDATE(supplier_id,supplier_invoice_display,invoice_date,version,updated_at) ON purchases_document TO beaha_app;
GRANT INSERT(id,document_id,ordinal,sku_id,unit_id,entered_qty,base_qty,numerator,denominator,unit_cost_minor,discount_minor), DELETE ON purchases_line TO beaha_app;
GRANT INSERT(id,line_id,serial_display,imeis), DELETE ON purchases_line_serial TO beaha_app;
GRANT INSERT(document_id,ordinal,amount_minor,mode_label,reference), DELETE ON purchases_payment_draft TO beaha_app;
GRANT INSERT(actor_id,action_key,request_key,location_id,payload_digest,result_ref,result_version) ON purchases_operation TO beaha_app;
GRANT INSERT(id,actor_id,action_key,target_ref,location_id,request_key,safe_changes) ON purchases_audit TO beaha_app;
COMMIT;
