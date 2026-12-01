-- Conditional purchase rule owner only; no application approval or policy mutation.
BEGIN;
DO $$ BEGIN IF current_user<>'beaha_migrator' OR pg_has_role('beaha_app','beaha_migrator','MEMBER') OR pg_has_role('beaha_app','beaha_operator','MEMBER') THEN RAISE EXCEPTION 'Restricted application role required'; END IF; END $$;
REVOKE ALL ON products_verified_purchase_rule FROM PUBLIC,beaha_app;
GRANT SELECT ON products_verified_purchase_rule TO beaha_app;
GRANT INSERT(supplier_registration_display,place_of_supply_code), UPDATE(supplier_registration_display,place_of_supply_code) ON purchases_document TO beaha_app;
COMMIT;
