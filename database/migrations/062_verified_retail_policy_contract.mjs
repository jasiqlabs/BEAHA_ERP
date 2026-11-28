// BE13 reviewed protected configuration contract; no legal values, active revisions or document rules seeded.
export const config={transaction:true};
export async function up(knex){await knex.raw(String.raw`
ALTER TABLE products_tax_class DROP CONSTRAINT products_tax_class_activation_gate;
ALTER TABLE products_tax_class ADD CONSTRAINT products_tax_class_activation_gate CHECK(
 (NOT active AND classification='UNCONFIGURED') OR
 (active AND classification IN ('GST','LAWFUL_NON_GST') AND current_policy_id IS NOT NULL)
);
ALTER TABLE products_tax_policy DROP CONSTRAINT products_tax_policy_activation_gate;
ALTER TABLE products_tax_policy ADD CONSTRAINT products_tax_policy_activation_gate CHECK(
 (NOT active AND rounding_strategy_key IS NULL AND legal_basis_ref IS NULL AND verification_ref IS NULL) OR
 (effective_from IS NOT NULL AND rounding_strategy_key IS NOT NULL AND rounding_strategy_key IN (
 'INCL_REDUCING_UP_CGST_UP','INCL_REDUCING_UP_SGST_UP','INCL_REDUCING_UP_CGST_DOWN','INCL_REDUCING_UP_SGST_DOWN',
 'INCL_NONREDUCING_UP_CGST_UP','INCL_NONREDUCING_UP_SGST_UP','INCL_NONREDUCING_UP_CGST_DOWN','INCL_NONREDUCING_UP_SGST_DOWN')
 AND legal_basis_ref IS NOT NULL AND length(btrim(legal_basis_ref))>0
 AND verification_ref IS NOT NULL AND length(btrim(verification_ref))>0
 AND ((classification='GST' AND basis IS NOT NULL AND basis='INCLUSIVE'
 AND rate_bps IS NOT NULL AND cgst_bps IS NOT NULL AND sgst_bps IS NOT NULL AND igst_bps IS NOT NULL
 AND cgst_bps=sgst_bps AND cgst_bps+sgst_bps=rate_bps AND igst_bps=rate_bps)
 OR classification='LAWFUL_NON_GST'))
);
-- A protected revision is inserted, never edited. A class cannot point at an
-- unverified revision while active. App draft CRUD retains its prior grants.
CREATE FUNCTION products_verified_tax_class_guard() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
 IF (TG_OP='UPDATE' AND OLD.active) OR NEW.active THEN
  IF current_user<>'beaha_migrator' THEN RAISE EXCEPTION 'Verified tax configuration requires protected approval' USING ERRCODE='23514'; END IF;
  IF NEW.active AND NOT EXISTS(SELECT FROM products_tax_policy p WHERE p.id=NEW.current_policy_id AND p.class_id=NEW.id AND p.active AND p.classification=NEW.classification)
  THEN RAISE EXCEPTION 'Verified current tax revision required' USING ERRCODE='23514'; END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER products_verified_tax_class_protect BEFORE INSERT OR UPDATE ON products_tax_class FOR EACH ROW EXECUTE FUNCTION products_verified_tax_class_guard();
CREATE FUNCTION products_verified_tax_policy_guard() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
 IF NEW.active OR NEW.rounding_strategy_key IS NOT NULL OR NEW.legal_basis_ref IS NOT NULL OR NEW.verification_ref IS NOT NULL THEN
  IF NOT NEW.active THEN RAISE EXCEPTION 'New verified revisions must be active' USING ERRCODE='23514'; END IF;
  IF current_user<>'beaha_migrator' THEN RAISE EXCEPTION 'Verified tax configuration requires protected approval' USING ERRCODE='23514'; END IF;
  -- Provisioning must acquire the identity policy guard before inserting
  -- revisions, under the same transaction as the class pointer update.
  PERFORM id FROM products_tax_class WHERE id=NEW.class_id FOR UPDATE;
  IF EXISTS(SELECT FROM products_tax_policy p WHERE p.class_id=NEW.class_id AND p.active
     AND daterange(p.effective_from,p.effective_to,'[)') && daterange(NEW.effective_from,NEW.effective_to,'[)'))
  THEN RAISE EXCEPTION 'Verified tax periods must not overlap' USING ERRCODE='23514'; END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER products_verified_tax_policy_protect BEFORE INSERT ON products_tax_policy FOR EACH ROW EXECUTE FUNCTION products_verified_tax_policy_guard();
-- A verified revision can only be retired, never rewritten or reactivated.
-- Retired evidence is retained; new verified revisions may replace an open
-- ended prior period after retirement in the same protected transaction.
DROP TRIGGER products_tax_policy_guard ON products_tax_policy;
CREATE FUNCTION products_verified_tax_policy_history() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Tax policy history cannot be deleted' USING ERRCODE='23514'; END IF;
 IF current_user<>'beaha_migrator' OR NOT OLD.active OR NEW.active
 OR to_jsonb(NEW)-'active' IS DISTINCT FROM to_jsonb(OLD)-'active'
 THEN RAISE EXCEPTION 'Tax policy revisions are immutable; only protected retirement is permitted' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER products_tax_policy_guard BEFORE UPDATE OR DELETE ON products_tax_policy FOR EACH ROW EXECUTE FUNCTION products_verified_tax_policy_history();
CREATE FUNCTION products_tax_retirement_reconcile() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
 IF EXISTS(SELECT FROM products_tax_class c JOIN products_tax_policy p ON p.id=c.current_policy_id AND p.class_id=c.id
 WHERE c.id=NEW.class_id AND c.active AND (NOT p.active OR p.classification<>c.classification))
 THEN RAISE EXCEPTION 'Retired tax revision requires a replacement or inactive class' USING ERRCODE='23514'; END IF;
 RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER products_tax_retirement_reconciled AFTER UPDATE ON products_tax_policy DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION products_tax_retirement_reconcile();
-- Existing protected numbering policy owns the document variant; a numbering
-- only policy remains valid for setup, but cannot authorize an actual quote.
ALTER TABLE sales_verified_series_policy ADD COLUMN valid_from date, ADD COLUMN valid_to date, ADD COLUMN checkout_rule jsonb;
ALTER TABLE sales_verified_series_policy ADD CONSTRAINT sales_verified_checkout_shape CHECK(
 (valid_from IS NULL AND valid_to IS NULL AND checkout_rule IS NULL) OR
 (valid_from IS NOT NULL AND valid_to IS NOT NULL AND valid_from<valid_to AND checkout_rule IS NOT NULL AND jsonb_typeof(checkout_rule)='object')
);
CREATE FUNCTION sales_checkout_rule_protect() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
 IF TG_OP='UPDATE' AND ROW(NEW.valid_from,NEW.valid_to,NEW.checkout_rule) IS DISTINCT FROM ROW(OLD.valid_from,OLD.valid_to,OLD.checkout_rule)
 THEN RAISE EXCEPTION 'Verified checkout rule is immutable' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER sales_checkout_rule_immutable BEFORE UPDATE ON sales_verified_series_policy FOR EACH ROW EXECUTE FUNCTION sales_checkout_rule_protect();
`);}
export async function down(){throw new Error('Verified retail policy rollback requires approved recovery.');}
