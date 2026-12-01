// BE05/08 conditional purchase-specific configuration; no actual policy seeded.
export const config={transaction:true};
export async function up(knex){await knex.raw(String.raw`
CREATE TABLE products_verified_purchase_rule (
 id uuid PRIMARY KEY,
 tax_policy_id uuid NOT NULL REFERENCES products_tax_policy(id) ON DELETE RESTRICT,
 tax_policy_revision bigint NOT NULL CHECK(tax_policy_revision>0),
 location_id uuid NOT NULL REFERENCES locations_location(id) ON DELETE RESTRICT,
 registration_id uuid REFERENCES locations_registration(id) ON DELETE RESTRICT,
 registration_version bigint CHECK(registration_version>0),
 supplier_state_code varchar(2) CHECK(supplier_state_code ~ '^[0-9]{2}$'),
 place_of_supply_code varchar(2) CHECK(place_of_supply_code ~ '^[0-9]{2}$'),
 place_of_supply_label varchar(120),
 scope_kind text NOT NULL CHECK(scope_kind IN ('REGISTRATION','LOCATION')),
 supply_mode text NOT NULL CHECK(supply_mode IN ('INTRA_STATE','INTER_STATE','LAWFUL_NON_GST')),
 basis text NOT NULL CHECK(basis IN ('INCLUSIVE','EXCLUSIVE')),
 discount_treatment text NOT NULL CHECK(discount_treatment='REDUCES_TAXABLE_VALUE'),
 gross_rounding text NOT NULL CHECK(gross_rounding IN ('EXACT_PAISE','HALF_UP_PAISE')),
 tax_rounding text NOT NULL CHECK(tax_rounding IN ('COMPONENT_HALF_UP','TOTAL_HALF_UP_CGST_FIRST','TOTAL_HALF_UP_SGST_FIRST')),
 valid_from date NOT NULL,
 valid_to date,
 verification_ref varchar(64) NOT NULL CHECK(verification_ref ~ '^[0-9a-f]{64}$'),
 legal_basis_ref varchar(200) NOT NULL CHECK(length(btrim(legal_basis_ref))>0),
 active boolean NOT NULL DEFAULT true,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 retired_at timestamptz,
 CHECK((registration_id IS NULL)=(registration_version IS NULL)),
 CHECK(scope_kind<>'REGISTRATION' OR registration_id IS NOT NULL),
 CHECK((place_of_supply_code IS NULL AND place_of_supply_label IS NULL) OR (place_of_supply_code IS NOT NULL AND place_of_supply_label IS NOT NULL AND length(btrim(place_of_supply_label))>0 AND place_of_supply_label !~ '[[:cntrl:]]')),
 CHECK(supply_mode='LAWFUL_NON_GST' OR (scope_kind='REGISTRATION' AND registration_id IS NOT NULL AND supplier_state_code IS NOT NULL AND place_of_supply_code IS NOT NULL AND ((supply_mode='INTRA_STATE' AND supplier_state_code=place_of_supply_code) OR (supply_mode='INTER_STATE' AND supplier_state_code<>place_of_supply_code)))),
 CHECK(valid_to IS NULL OR valid_to>valid_from),
 CHECK(active=(retired_at IS NULL))
);
CREATE UNIQUE INDEX products_purchase_rule_current ON products_verified_purchase_rule(tax_policy_id,location_id,registration_id,registration_version,supplier_state_code,place_of_supply_code) NULLS NOT DISTINCT WHERE active;
CREATE INDEX products_purchase_rule_scope ON products_verified_purchase_rule(location_id,registration_id,registration_version,valid_from,valid_to) WHERE active;
CREATE FUNCTION products_purchase_rule_protect() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
 IF current_user<>'beaha_migrator' OR TG_OP='DELETE' THEN RAISE EXCEPTION 'Verified purchase policy requires protected approval' USING ERRCODE='23514'; END IF;
 IF TG_OP='INSERT' THEN
  IF NOT NEW.active OR NEW.retired_at IS NOT NULL THEN RAISE EXCEPTION 'New purchase policy must be active' USING ERRCODE='23514'; END IF;
  IF NOT EXISTS(SELECT 1 FROM products_tax_policy p JOIN products_tax_class c ON c.id=p.class_id WHERE p.id=NEW.tax_policy_id AND p.revision=NEW.tax_policy_revision AND p.active AND c.active AND c.current_policy_id=p.id AND p.classification=c.classification AND p.verification_ref IS NOT NULL AND p.legal_basis_ref IS NOT NULL AND p.rounding_strategy_key IS NOT NULL AND p.effective_from<=NEW.valid_from AND (p.effective_to IS NULL OR (NEW.valid_to IS NOT NULL AND NEW.valid_to<=p.effective_to)) AND p.classification=CASE WHEN NEW.supply_mode='LAWFUL_NON_GST' THEN 'LAWFUL_NON_GST' ELSE 'GST' END) THEN RAISE EXCEPTION 'Current verified product tax policy required' USING ERRCODE='23514'; END IF;
  IF NOT EXISTS(SELECT 1 FROM locations_location l LEFT JOIN locations_registration r ON r.id=l.registration_id AND r.active WHERE l.id=NEW.location_id AND l.active AND NEW.registration_id IS NOT DISTINCT FROM r.id AND NEW.registration_version IS NOT DISTINCT FROM r.version AND (NEW.supply_mode='LAWFUL_NON_GST' OR (r.gstin IS NOT NULL AND r.gstin ~ '^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][A-Z0-9]Z[A-Z0-9]$' AND left(r.gstin,2)=r.state_code))) THEN RAISE EXCEPTION 'Current verified purchase receiving location required' USING ERRCODE='23514'; END IF;
 ELSE
  IF NOT OLD.active OR NEW.active OR to_jsonb(NEW)-'active'-'retired_at' IS DISTINCT FROM to_jsonb(OLD)-'active'-'retired_at' THEN RAISE EXCEPTION 'Purchase policy history is immutable; only retirement is allowed' USING ERRCODE='23514'; END IF;
  NEW.retired_at=clock_timestamp();
 END IF;
 -- Protected provisioning takes the identity guard before any policy write.
 UPDATE identity_security_guard SET policy_version=policy_version+1 WHERE id=1;
 IF NOT FOUND THEN RAISE EXCEPTION 'Identity policy guard unavailable' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER products_purchase_rule_guard BEFORE INSERT OR UPDATE OR DELETE ON products_verified_purchase_rule FOR EACH ROW EXECUTE FUNCTION products_purchase_rule_protect();
ALTER TABLE purchases_document DROP CONSTRAINT purchases_document_unverified_facts;
ALTER TABLE purchases_document ADD CONSTRAINT purchases_document_structural_legal_facts CHECK(
 (supplier_registration_display IS NULL OR supplier_registration_display ~ '^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][A-Z0-9]Z[A-Z0-9]$') AND
 (place_of_supply_code IS NULL OR place_of_supply_code ~ '^[0-9]{2}$'));
CREATE FUNCTION purchases_verify_purchase_strategy() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
 IF NEW.state='COMPLETED' AND OLD.state='DRAFT' THEN
  IF EXISTS(SELECT 1 FROM purchases_line l
   LEFT JOIN products_verified_purchase_rule p ON p.id::text=l.price_tax_snapshot->>'purchaseRuleRef'
   LEFT JOIN products_rate rate ON rate.sku_id=l.sku_id
   LEFT JOIN products_tax_policy tax_policy ON tax_policy.id=p.tax_policy_id
   LEFT JOIN locations_location loc ON loc.id=NEW.location_id
   LEFT JOIN locations_registration reg ON reg.id=loc.registration_id AND reg.active
   WHERE l.document_id=NEW.id AND (
    p.id IS NULL OR NOT p.active OR p.location_id<>NEW.location_id OR NOT loc.active OR
    p.tax_policy_id IS DISTINCT FROM l.policy_ref OR p.tax_policy_revision IS DISTINCT FROM l.policy_version OR
    rate.tax_class_id IS NULL OR tax_policy.class_id IS DISTINCT FROM rate.tax_class_id OR
    tax_policy.classification IS DISTINCT FROM l.classification OR
    p.registration_id IS DISTINCT FROM reg.id OR p.registration_version IS DISTINCT FROM reg.version OR
    p.supplier_state_code IS DISTINCT FROM left(NEW.supplier_registration_display,2) OR p.place_of_supply_code IS DISTINCT FROM NEW.place_of_supply_code OR
    p.valid_from>NEW.invoice_date OR (p.valid_to IS NOT NULL AND NEW.invoice_date>=p.valid_to) OR
    (CASE WHEN p.supply_mode='LAWFUL_NON_GST' THEN 'LAWFUL_NON_GST' ELSE 'GST' END) IS DISTINCT FROM l.classification OR
    NEW.legal_scope_key IS DISTINCT FROM (CASE WHEN p.scope_kind='REGISTRATION' THEN 'registration:'||reg.id::text ELSE 'location:'||NEW.location_id::text END) OR
    (p.supply_mode<>'LAWFUL_NON_GST' AND (reg.gstin IS NULL OR reg.gstin !~ '^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][A-Z0-9]Z[A-Z0-9]$' OR left(reg.gstin,2)<>reg.state_code)) OR
    (l.price_tax_snapshot->>'taxableMinor') IS NULL OR (l.price_tax_snapshot->>'taxableMinor') !~ '^(0|[1-9][0-9]{0,18})$' OR
    (l.price_tax_snapshot->>'taxableMinor')::numeric+l.tax_minor IS DISTINCT FROM l.payable_minor::numeric OR
    jsonb_typeof(l.price_tax_snapshot->'components') IS DISTINCT FROM 'array' OR
    (SELECT coalesce(sum((c->>'amountMinor')::numeric),0) FROM jsonb_array_elements(l.price_tax_snapshot->'components') c) IS DISTINCT FROM l.tax_minor::numeric OR
    EXISTS (SELECT 1 FROM jsonb_array_elements(l.price_tax_snapshot->'components') c WHERE jsonb_typeof(c) IS DISTINCT FROM 'object' OR (c->>'amountMinor') IS NULL OR (c->>'amountMinor') !~ '^(0|[1-9][0-9]{0,18})
    (l.classification='LAWFUL_NON_GST' AND l.tax_minor<>0)
   )) THEN RAISE EXCEPTION 'Current verified purchase strategy and reconciled facts required' USING ERRCODE='23514'; END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER purchases_document_verified_strategy BEFORE UPDATE ON purchases_document FOR EACH ROW EXECUTE FUNCTION purchases_verify_purchase_strategy();
REVOKE ALL ON products_verified_purchase_rule FROM PUBLIC;
`);}
export async function down(){throw new Error('Verified purchase policy rollback requires approved backup or forward repair.');}
 OR (c->>'label') IS NULL) OR
    (CASE p.supply_mode WHEN 'INTRA_STATE' THEN (SELECT array_agg(c->>'label' ORDER BY c->>'label') FROM jsonb_array_elements(l.price_tax_snapshot->'components') c) IS DISTINCT FROM ARRAY['CGST','SGST']::text[] WHEN 'INTER_STATE' THEN (SELECT array_agg(c->>'label' ORDER BY c->>'label') FROM jsonb_array_elements(l.price_tax_snapshot->'components') c) IS DISTINCT FROM ARRAY['IGST']::text[] ELSE jsonb_array_length(l.price_tax_snapshot->'components')<>0 END) OR
    (l.classification='LAWFUL_NON_GST' AND l.tax_minor<>0)
   )) THEN RAISE EXCEPTION 'Current verified purchase strategy and reconciled facts required' USING ERRCODE='23514'; END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER purchases_document_verified_strategy BEFORE UPDATE ON purchases_document FOR EACH ROW EXECUTE FUNCTION purchases_verify_purchase_strategy();
REVOKE ALL ON products_verified_purchase_rule FROM PUBLIC;
`);}
export async function down(){throw new Error('Verified purchase policy rollback requires approved backup or forward repair.');}
