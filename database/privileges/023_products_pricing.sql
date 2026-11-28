-- BE-05 US-002: apply only as authorized migration owner after 023.
BEGIN;
DO $$ BEGIN
 IF current_user <> 'beaha_migrator' OR pg_has_role('beaha_app','beaha_migrator','MEMBER') OR pg_has_role('beaha_app','beaha_operator','MEMBER')
 OR NOT EXISTS (SELECT FROM pg_roles WHERE rolname='beaha_app' AND NOT(rolsuper OR rolcreaterole OR rolcreatedb OR rolreplication OR rolbypassrls))
 THEN RAISE EXCEPTION 'Restricted application role required'; END IF;
END $$;
REVOKE ALL ON products_rate,products_tax_class,products_tax_policy FROM PUBLIC;
GRANT SELECT ON products_rate,products_tax_class,products_tax_policy TO beaha_app;
GRANT INSERT(sku_id,purchase_minor,sale_minor,minimum_minor,mrp_minor,discount_applicable,tax_class_id) ON products_rate TO beaha_app;
GRANT UPDATE(purchase_minor,sale_minor,minimum_minor,mrp_minor,discount_applicable,tax_class_id,version,updated_at) ON products_rate TO beaha_app;
GRANT INSERT(id,name) ON products_tax_class TO beaha_app;
GRANT UPDATE(name,current_policy_id,version,updated_at) ON products_tax_class TO beaha_app;
GRANT INSERT(id,class_id,revision,classification,effective_from,effective_to,rate_bps,cgst_bps,sgst_bps,igst_bps,basis) ON products_tax_policy TO beaha_app;
COMMIT;
