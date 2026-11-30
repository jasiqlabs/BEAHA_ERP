BEGIN;
DO $$ BEGIN
 IF current_user <> 'beaha_migrator' OR pg_has_role('beaha_app','beaha_migrator','MEMBER') OR pg_has_role('beaha_app','beaha_operator','MEMBER')
 OR NOT EXISTS(SELECT FROM pg_roles WHERE rolname='beaha_app' AND NOT(rolsuper OR rolcreaterole OR rolcreatedb OR rolreplication OR rolbypassrls))
 THEN RAISE EXCEPTION 'Restricted application role required'; END IF;
END $$;
REVOKE ALL ON purchase_returns_verified_authority,purchase_returns_posting_authority,purchase_returns_document,purchase_returns_line,purchase_returns_settlement,purchase_returns_operation,purchase_returns_audit FROM PUBLIC,beaha_app;
GRANT SELECT ON purchase_returns_verified_authority,purchase_returns_posting_authority,purchase_returns_document,purchase_returns_line,purchase_returns_settlement,purchase_returns_operation,purchase_returns_audit TO beaha_app;
GRANT INSERT(id,original_purchase_id,location_id,supplier_id,original_invoice_snapshot,reason,business_date,posted_by,approved_return_policy_snapshot,total_minor,refund_minor,credit_minor,posting_verification_ref,posting_policy_revision,template_revision,assembly_state) ON purchase_returns_document TO beaha_app;
GRANT UPDATE(assembly_state) ON purchase_returns_document TO beaha_app;
GRANT USAGE,SELECT ON SEQUENCE purchase_returns_document_number_seq TO beaha_app;
GRANT INSERT(id,return_id,original_purchase_id,source_purchase_line_id,ordinal,base_qty,unit_id,original_line_snapshot,allocated_gross_minor,allocated_discount_minor,allocated_taxable_minor,allocated_tax_minor,allocated_tax_components,allocated_total_minor) ON purchase_returns_line TO beaha_app;
GRANT INSERT(id,return_id,ordinal,kind,amount_minor,recorded_mode_label,reference_display) ON purchase_returns_settlement TO beaha_app;
GRANT INSERT(actor_id,action_key,request_key,location_id,return_id,payload_digest) ON purchase_returns_operation TO beaha_app;
GRANT INSERT(id,actor_id,action_key,request_key,location_id,return_id,safe_changes) ON purchase_returns_audit TO beaha_app;
COMMIT;
