BEGIN;
DO $$ BEGIN
 IF current_user <> 'beaha_migrator' OR pg_has_role('beaha_app','beaha_migrator','MEMBER') OR pg_has_role('beaha_app','beaha_operator','MEMBER')
 OR NOT EXISTS(SELECT FROM pg_roles WHERE rolname='beaha_app' AND NOT(rolsuper OR rolcreaterole OR rolcreatedb OR rolreplication OR rolbypassrls))
 THEN RAISE EXCEPTION 'Restricted application role required'; END IF;
END $$;
REVOKE ALL ON sales_document,sales_line,sales_line_unit,sales_allocation,sales_operation,sales_audit FROM PUBLIC;
GRANT SELECT ON sales_document,sales_line,sales_line_unit,sales_allocation,sales_operation,sales_audit TO beaha_app;
GRANT UPDATE(next_number) ON sales_series TO beaha_app;
GRANT INSERT(id,branch_id,customer_id,customer_snapshot,registration_snapshot,legal_scope_key,financial_year_key,classification,series_id,series_key,number_counter,invoice_display,business_date,completed_by,policy_snapshot,template_revision,gross_minor,discount_minor,tax_minor,rounding_adjustment_minor,payable_minor,paid_minor,assembly_state) ON sales_document TO beaha_app;
GRANT UPDATE(assembly_state) ON sales_document TO beaha_app;
GRANT INSERT(id,sale_id,ordinal,sku_id,unit_id,entered_qty,base_qty,conversion_numerator,conversion_denominator,unit_price_minor,product_snapshot,rate_snapshot,tax_snapshot,discount_snapshot,price_basis,classification,pre_discount_minor,item_discount_minor,bill_discount_minor,post_tax_discount_minor,taxable_minor,cgst_minor,sgst_minor,igst_minor,tax_total_minor,line_payable_minor) ON sales_line TO beaha_app;
GRANT INSERT(sale_id,line_id,sku_id,unit_id) ON sales_line_unit TO beaha_app;
GRANT INSERT(id,sale_id,ordinal,mode,amount_minor,reference_display,receipt_display,receipt_template_revision) ON sales_allocation TO beaha_app;
GRANT INSERT(actor_id,action_key,request_key,branch_id,sale_id,digest) ON sales_operation TO beaha_app;
GRANT INSERT(id,actor_id,action_key,request_key,safe_changes) ON sales_audit TO beaha_app;
GRANT UPDATE(sold_sale_ref,sold_line_ref) ON inventory_unit TO beaha_app;
COMMIT;
