// BE08 completion persistence; D04 activation remains gated by the actual product owner.
export const config={transaction:true};
export async function up(knex){await knex.raw(String.raw`
ALTER TABLE purchases_document DROP CONSTRAINT purchases_document_draft_only;
ALTER TABLE purchases_document ADD COLUMN legal_scope_key varchar(160), ADD COLUMN registration_snapshot jsonb, ADD COLUMN supplier_snapshot jsonb, ADD COLUMN approved_policy_snapshot jsonb, ADD COLUMN payable_minor bigint, ADD COLUMN paid_minor bigint, ADD COLUMN completed_at timestamptz, ADD COLUMN completed_by uuid REFERENCES identity_users(id) ON DELETE RESTRICT;
ALTER TABLE purchases_document ADD CONSTRAINT purchases_document_completion_state CHECK (
 (state='DRAFT' AND legal_scope_key IS NULL AND registration_snapshot IS NULL AND supplier_snapshot IS NULL AND approved_policy_snapshot IS NULL AND payable_minor IS NULL AND paid_minor IS NULL AND completed_at IS NULL AND completed_by IS NULL)
 OR (state='COMPLETED' AND legal_scope_key IS NOT NULL AND legal_scope_key<>'' AND registration_snapshot IS NOT NULL AND jsonb_typeof(registration_snapshot)='object' AND supplier_snapshot IS NOT NULL AND jsonb_typeof(supplier_snapshot)='object' AND approved_policy_snapshot IS NOT NULL AND jsonb_typeof(approved_policy_snapshot)='object' AND payable_minor IS NOT NULL AND paid_minor IS NOT NULL AND paid_minor>=0 AND payable_minor>=paid_minor AND completed_at IS NOT NULL AND completed_by IS NOT NULL));
CREATE UNIQUE INDEX purchases_completed_invoice_unique ON purchases_document(supplier_id,legal_scope_key,supplier_invoice_key) WHERE state='COMPLETED';
ALTER TABLE purchases_line ADD COLUMN classification text, ADD COLUMN policy_ref uuid REFERENCES products_tax_policy(id) ON DELETE RESTRICT, ADD COLUMN policy_version bigint, ADD COLUMN price_tax_snapshot jsonb, ADD COLUMN tax_minor bigint, ADD COLUMN payable_minor bigint;
ALTER TABLE purchases_line ADD CONSTRAINT purchases_line_completed_facts CHECK (
 (classification IS NULL AND policy_ref IS NULL AND policy_version IS NULL AND price_tax_snapshot IS NULL AND tax_minor IS NULL AND payable_minor IS NULL)
 OR (classification IS NOT NULL AND classification IN ('GST','LAWFUL_NON_GST') AND policy_ref IS NOT NULL AND policy_version IS NOT NULL AND policy_version>0 AND price_tax_snapshot IS NOT NULL AND jsonb_typeof(price_tax_snapshot)='object' AND tax_minor IS NOT NULL AND tax_minor>=0 AND payable_minor IS NOT NULL AND payable_minor>=tax_minor));
CREATE TABLE purchases_payment (
 id uuid PRIMARY KEY,document_id uuid NOT NULL REFERENCES purchases_document(id) ON DELETE RESTRICT,
 ordinal integer NOT NULL CHECK(ordinal>0), amount_minor bigint NOT NULL CHECK(amount_minor>0),
 mode_label varchar(80) NOT NULL CHECK(mode_label=btrim(mode_label) AND mode_label<>''),recorded_reference varchar(120) CHECK(recorded_reference IS NULL OR (recorded_reference=btrim(recorded_reference) AND recorded_reference<>'')),
 recorded_at timestamptz NOT NULL DEFAULT now(),UNIQUE(document_id,ordinal));
CREATE TABLE purchases_acquisition (
 line_id uuid NOT NULL REFERENCES purchases_line(id) ON DELETE RESTRICT,
 unit_id uuid NOT NULL REFERENCES inventory_unit(id) ON DELETE RESTRICT,PRIMARY KEY(line_id,unit_id));
CREATE INDEX purchases_acquisition_unit ON purchases_acquisition(unit_id);
ALTER TABLE purchases_operation DROP CONSTRAINT purchases_operation_action_key_check;
ALTER TABLE purchases_operation ADD CONSTRAINT purchases_operation_action_key_check CHECK(action_key IN ('suppliers.create','suppliers.edit','suppliers.status','purchases.create','purchases.edit','purchases.complete'));
ALTER TABLE purchases_operation ADD CONSTRAINT purchases_operation_completion_scope CHECK(action_key<>'purchases.complete' OR location_id IS NOT NULL);
ALTER TABLE purchases_audit DROP CONSTRAINT purchases_audit_action_key_check;
ALTER TABLE purchases_audit ADD CONSTRAINT purchases_audit_action_key_check CHECK(action_key IN ('suppliers.create','suppliers.edit','suppliers.status','purchases.create','purchases.edit','purchases.complete'));
ALTER TABLE purchases_audit ADD CONSTRAINT purchases_audit_completion_scope CHECK(action_key<>'purchases.complete' OR location_id IS NOT NULL);
CREATE OR REPLACE FUNCTION purchases_protect_document() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
DECLARE line_total numeric; payment_total numeric;
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Purchase history must be retained' USING ERRCODE='23514'; END IF;
 IF OLD.state='COMPLETED' OR NEW.id IS DISTINCT FROM OLD.id OR NEW.location_id IS DISTINCT FROM OLD.location_id OR NEW.created_by IS DISTINCT FROM OLD.created_by OR NEW.created_at IS DISTINCT FROM OLD.created_at OR NEW.version<>OLD.version+1 THEN
  RAISE EXCEPTION 'Purchase origin or completed facts are protected' USING ERRCODE='23514';
 END IF;
 IF NEW.state='COMPLETED' THEN
  IF NEW.supplier_id IS DISTINCT FROM OLD.supplier_id OR NEW.supplier_invoice_display IS DISTINCT FROM OLD.supplier_invoice_display OR NEW.invoice_date IS DISTINCT FROM OLD.invoice_date OR NEW.supplier_registration_display IS DISTINCT FROM OLD.supplier_registration_display OR NEW.place_of_supply_code IS DISTINCT FROM OLD.place_of_supply_code THEN RAISE EXCEPTION 'Review the original draft before completion' USING ERRCODE='23514'; END IF;
  IF NOT EXISTS(SELECT 1 FROM purchases_line WHERE document_id=OLD.id) OR EXISTS(SELECT 1 FROM purchases_line WHERE document_id=OLD.id AND payable_minor IS NULL) OR EXISTS(SELECT 1 FROM purchases_payment_draft WHERE document_id=OLD.id) THEN RAISE EXCEPTION 'Purchase completion facts are incomplete' USING ERRCODE='23514'; END IF;
  -- A posted line must refer to a genuinely verified active owner policy, never a draft rate.
  IF EXISTS(SELECT 1 FROM purchases_line l LEFT JOIN products_tax_policy p ON p.id=l.policy_ref LEFT JOIN products_tax_class c ON c.id=p.class_id WHERE l.document_id=OLD.id AND (p.id IS NULL OR NOT p.active OR NOT c.active OR p.revision<>l.policy_version OR p.classification<>l.classification OR c.current_policy_id IS DISTINCT FROM p.id OR p.verification_ref IS NULL OR p.legal_basis_ref IS NULL OR p.rounding_strategy_key IS NULL OR p.effective_from IS NULL OR p.effective_from>OLD.invoice_date OR (p.effective_to IS NOT NULL AND OLD.invoice_date>=p.effective_to))) THEN RAISE EXCEPTION 'Verified purchase tax setup required' USING ERRCODE='23514'; END IF;
  SELECT coalesce(sum(payable_minor),0) INTO line_total FROM purchases_line WHERE document_id=OLD.id;
  SELECT coalesce(sum(amount_minor),0) INTO payment_total FROM purchases_payment WHERE document_id=OLD.id;
  IF line_total IS DISTINCT FROM NEW.payable_minor::numeric OR payment_total IS DISTINCT FROM NEW.paid_minor::numeric THEN RAISE EXCEPTION 'Purchase amounts must reconcile' USING ERRCODE='23514'; END IF;
 END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER purchases_payment_insert_guard BEFORE INSERT ON purchases_payment FOR EACH ROW EXECUTE FUNCTION purchases_protect_draft_child();
CREATE TRIGGER purchases_payment_immutable BEFORE UPDATE OR DELETE ON purchases_payment FOR EACH ROW EXECUTE FUNCTION purchases_immutable_history();
CREATE FUNCTION purchases_acquisition_guard() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
DECLARE s text; purchase_ref uuid;
BEGIN
 SELECT document_id INTO purchase_ref FROM purchases_line WHERE id=NEW.line_id;
 SELECT state INTO s FROM purchases_document WHERE id=purchase_ref FOR UPDATE;
 IF s IS DISTINCT FROM 'DRAFT' THEN RAISE EXCEPTION 'Purchase acquisition is protected' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER purchases_acquisition_insert_guard BEFORE INSERT ON purchases_acquisition FOR EACH ROW EXECUTE FUNCTION purchases_acquisition_guard();
CREATE TRIGGER purchases_acquisition_immutable BEFORE UPDATE OR DELETE ON purchases_acquisition FOR EACH ROW EXECUTE FUNCTION purchases_immutable_history();
-- Ensure no prepared completion child can be committed while its document is still a draft.
CREATE FUNCTION purchases_require_completed_parent() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
DECLARE purchase_ref uuid; s text;
BEGIN
 IF TG_TABLE_NAME='purchases_acquisition' THEN SELECT document_id INTO purchase_ref FROM purchases_line WHERE id=NEW.line_id; ELSE purchase_ref:=NEW.document_id; END IF;
 SELECT state INTO s FROM purchases_document WHERE id=purchase_ref;
 IF s IS DISTINCT FROM 'COMPLETED' THEN RAISE EXCEPTION 'Purchase completion must be atomic' USING ERRCODE='23514'; END IF;
 RETURN NULL;
END; $$;
CREATE CONSTRAINT TRIGGER purchases_payment_final_parent AFTER INSERT ON purchases_payment DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION purchases_require_completed_parent();
CREATE CONSTRAINT TRIGGER purchases_acquisition_final_parent AFTER INSERT ON purchases_acquisition DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION purchases_require_completed_parent();
CREATE CONSTRAINT TRIGGER purchases_line_final_parent AFTER UPDATE ON purchases_line DEFERRABLE INITIALLY DEFERRED FOR EACH ROW WHEN (NEW.payable_minor IS NOT NULL) EXECUTE FUNCTION purchases_require_completed_parent();
INSERT INTO identity_actions(action_key,label,module_key,feature_label,kind,delivered,scope_kind,sensitive) VALUES
 ('purchases.complete','Review and complete purchases','purchases','Purchase completion','action',true,'location',true);
-- Extend only the approved unused, unchanged purchase operator template, no payment or existing-account grant.
INSERT INTO identity_role_actions(role_id,action_key) SELECT r.id,'purchases.complete' FROM identity_roles r WHERE r.template_key='purchase_operator' AND r.active AND r.version=1 AND NOT EXISTS(SELECT 1 FROM identity_users u WHERE u.role_id=r.id AND u.active) ON CONFLICT DO NOTHING;
UPDATE identity_security_guard SET policy_version=policy_version+1 WHERE id=1;
`);}
export async function down(){throw new Error('Purchase completion rollback requires approved backup and recovery.');}
