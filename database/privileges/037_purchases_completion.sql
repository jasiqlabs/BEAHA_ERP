-- BE08 completion candidate. No direct completed insert, deletion or change to earlier owner tables.
BEGIN;
DO $$ BEGIN
 IF current_user <> 'beaha_migrator' OR pg_has_role('beaha_app','beaha_migrator','MEMBER') OR pg_has_role('beaha_app','beaha_operator','MEMBER') THEN RAISE EXCEPTION 'Restricted application role required'; END IF;
END $$;
REVOKE ALL ON purchases_payment,purchases_acquisition FROM PUBLIC;
GRANT SELECT ON purchases_payment,purchases_acquisition TO beaha_app;
GRANT INSERT(id,document_id,ordinal,amount_minor,mode_label,recorded_reference) ON purchases_payment TO beaha_app;
GRANT INSERT(line_id,unit_id) ON purchases_acquisition TO beaha_app;
GRANT UPDATE(state,legal_scope_key,registration_snapshot,supplier_snapshot,approved_policy_snapshot,payable_minor,paid_minor,completed_at,completed_by) ON purchases_document TO beaha_app;
GRANT UPDATE(classification,policy_ref,policy_version,price_tax_snapshot,tax_minor,payable_minor) ON purchases_line TO beaha_app;
COMMIT;
