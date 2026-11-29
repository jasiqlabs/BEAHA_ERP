-- BE15 US001 limited application rights; no conversion or history mutation.
BEGIN;
DO $$ BEGIN
 IF current_user <> 'beaha_migrator' OR pg_has_role('beaha_app','beaha_migrator','MEMBER') OR pg_has_role('beaha_app','beaha_operator','MEMBER')
 OR NOT EXISTS(SELECT FROM pg_roles WHERE rolname='beaha_app' AND NOT(rolsuper OR rolcreaterole OR rolcreatedb OR rolreplication OR rolbypassrls))
 THEN RAISE EXCEPTION 'Restricted application role required'; END IF;
END $$;
REVOKE ALL ON estimates_document,estimates_line,estimates_operation,estimates_audit FROM PUBLIC,beaha_app;
GRANT SELECT ON estimates_document,estimates_line,estimates_operation,estimates_audit TO beaha_app;
GRANT INSERT(id,branch_id,customer_id,customer_snapshot,branch_snapshot,estimate_date,notes,state,version,price_policy_snapshot,classification,gross_minor,discount_minor,tax_minor,rounding_minor,total_minor,template_revision,created_by) ON estimates_document TO beaha_app;
GRANT UPDATE(customer_id,customer_snapshot,branch_snapshot,estimate_date,notes,version,price_policy_snapshot,classification,gross_minor,discount_minor,tax_minor,rounding_minor,total_minor,template_revision,updated_at) ON estimates_document TO beaha_app;
GRANT INSERT(id,estimate_id,revision,ordinal,sku_id,unit_id,qty,base_qty,conversion_numerator,conversion_denominator,unit_price_minor,product_snapshot,rate_snapshot,tax_snapshot,discount_snapshot,price_basis,classification,gross_minor,item_discount_minor,bill_discount_minor,post_tax_discount_minor,taxable_minor,cgst_minor,sgst_minor,igst_minor,tax_minor,line_total_minor), DELETE ON estimates_line TO beaha_app;
GRANT INSERT(actor_id,action_key,request_key,branch_id,result_ref,result_version,digest) ON estimates_operation TO beaha_app;
GRANT INSERT(id,actor_id,action_key,request_key,safe_changes) ON estimates_audit TO beaha_app;
COMMIT;
