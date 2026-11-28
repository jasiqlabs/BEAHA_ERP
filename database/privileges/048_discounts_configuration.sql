BEGIN;
DO $$ BEGIN
 IF current_user <> 'beaha_migrator' OR pg_has_role('beaha_app','beaha_migrator','MEMBER') OR pg_has_role('beaha_app','beaha_operator','MEMBER')
 OR NOT EXISTS (SELECT FROM pg_roles WHERE rolname='beaha_app' AND NOT(rolsuper OR rolcreaterole OR rolcreatedb OR rolreplication OR rolbypassrls))
 THEN RAISE EXCEPTION 'Restricted application role required'; END IF;
END $$;
GRANT SELECT,INSERT ON discounts_rule,discounts_rule_revision,discounts_rule_sku,discounts_rule_role,discounts_coupon,discounts_operation,discounts_audit TO beaha_app;
GRANT UPDATE(name,active,current_revision,updated_at) ON discounts_rule TO beaha_app;
GRANT UPDATE(code,rule_id,active,valid_from,valid_to,usage_limit,version,updated_at) ON discounts_coupon TO beaha_app;
COMMIT;
