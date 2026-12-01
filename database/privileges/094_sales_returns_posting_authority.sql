BEGIN;
DO $$ BEGIN
 IF current_user <> 'beaha_migrator' OR pg_has_role('beaha_app','beaha_migrator','MEMBER') OR pg_has_role('beaha_app','beaha_operator','MEMBER')
 OR NOT EXISTS(SELECT FROM pg_roles WHERE rolname='beaha_app' AND NOT(rolsuper OR rolcreaterole OR rolcreatedb OR rolreplication OR rolbypassrls))
 THEN RAISE EXCEPTION 'Restricted application role required'; END IF;
END $$;
REVOKE ALL ON sales_returns_posting_authority FROM PUBLIC,beaha_app;
GRANT SELECT ON sales_returns_posting_authority TO beaha_app;
REVOKE ALL ON sales_returns_document,sales_returns_line,sales_returns_settlement,sales_returns_operation,sales_returns_audit FROM PUBLIC,beaha_app;
GRANT SELECT ON sales_returns_document,sales_returns_line,sales_returns_settlement,sales_returns_operation,sales_returns_audit TO beaha_app;
GRANT INSERT(id,original_sale_id,branch_id,customer_id,original_invoice_snapshot,reason,business_date,posted_by,approved_return_policy_snapshot,total_minor,refund_minor,credit_minor,document_rounding_minor,template_revision,posting_verification_ref,posting_policy_revision,assembly_state) ON sales_returns_document TO beaha_app;
GRANT UPDATE(assembly_state) ON sales_returns_document TO beaha_app;
GRANT USAGE,SELECT ON SEQUENCE sales_returns_document_number_seq TO beaha_app;
GRANT INSERT(id,return_id,original_sale_id,source_sale_line_id,ordinal,base_qty,unit_id,condition,original_line_snapshot,allocated_gross_minor,allocated_taxable_minor,allocated_discount_minor,allocated_pre_tax_discount_minor,allocated_post_tax_discount_minor,allocated_cgst_minor,allocated_sgst_minor,allocated_igst_minor,allocated_total_minor) ON sales_returns_line TO beaha_app;
GRANT INSERT(id,return_id,ordinal,kind,amount_minor,recorded_mode_label,reference_display,wallet_entry_ref) ON sales_returns_settlement TO beaha_app;
GRANT INSERT(actor_id,action_key,request_key,branch_id,return_id,payload_digest) ON sales_returns_operation TO beaha_app;
GRANT INSERT(id,actor_id,action_key,request_key,branch_id,return_id,safe_changes) ON sales_returns_audit TO beaha_app;
COMMIT;
