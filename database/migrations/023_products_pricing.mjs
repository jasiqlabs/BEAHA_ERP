// BE-05 US-002: versioned central rates and immutable, inactive tax drafts. No legal policy activated.
export const config={transaction:true};
export async function up(knex){await knex.raw(String.raw`
CREATE TABLE products_tax_class (
 id uuid PRIMARY KEY,
 name varchar(120) NOT NULL CHECK(name=btrim(name) AND name<>''),
 name_key text GENERATED ALWAYS AS (lower(btrim(name))) STORED UNIQUE,
 classification text NOT NULL DEFAULT 'UNCONFIGURED' CHECK(classification IN ('UNCONFIGURED','GST','LAWFUL_NON_GST')),
 active boolean NOT NULL DEFAULT false,
 current_policy_id uuid,
 version bigint NOT NULL DEFAULT 1 CHECK(version>0),
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 CONSTRAINT products_tax_class_activation_gate CHECK(NOT active AND classification='UNCONFIGURED')
);
CREATE TABLE products_tax_policy (
 id uuid PRIMARY KEY,
 class_id uuid NOT NULL REFERENCES products_tax_class(id) ON DELETE RESTRICT,
 revision bigint NOT NULL CHECK(revision>0),
 classification text NOT NULL CHECK(classification IN ('UNCONFIGURED','GST','LAWFUL_NON_GST')),
 effective_from date,
 effective_to date,
 rate_bps integer CHECK(rate_bps BETWEEN 0 AND 10000),
 cgst_bps integer CHECK(cgst_bps BETWEEN 0 AND 10000),
 sgst_bps integer CHECK(sgst_bps BETWEEN 0 AND 10000),
 igst_bps integer CHECK(igst_bps BETWEEN 0 AND 10000),
 basis text CHECK(basis IN ('INCLUSIVE','EXCLUSIVE')),
 rounding_strategy_key varchar(120),
 legal_basis_ref varchar(200),
 verification_ref varchar(200),
 active boolean NOT NULL DEFAULT false,
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(class_id,revision), UNIQUE(id,class_id),
 CHECK(effective_to IS NULL OR (effective_from IS NOT NULL AND effective_to>effective_from)),
 CHECK(classification='GST' OR (rate_bps IS NULL AND cgst_bps IS NULL AND sgst_bps IS NULL AND igst_bps IS NULL AND basis IS NULL)),
 CHECK(rate_bps IS NULL OR cgst_bps IS NULL OR sgst_bps IS NULL OR cgst_bps+sgst_bps=rate_bps),
 CHECK(rate_bps IS NULL OR igst_bps IS NULL OR igst_bps=rate_bps),
 CONSTRAINT products_tax_policy_activation_gate CHECK(NOT active AND rounding_strategy_key IS NULL AND legal_basis_ref IS NULL AND verification_ref IS NULL)
);
ALTER TABLE products_tax_class ADD CONSTRAINT products_tax_class_current_policy_fk FOREIGN KEY(current_policy_id,id) REFERENCES products_tax_policy(id,class_id) ON DELETE RESTRICT;
CREATE INDEX products_tax_policy_effective_idx ON products_tax_policy(class_id,effective_from,effective_to);
CREATE TRIGGER products_tax_class_guard BEFORE UPDATE OR DELETE ON products_tax_class FOR EACH ROW EXECUTE FUNCTION products_protect_version();
CREATE TRIGGER products_tax_policy_guard BEFORE UPDATE OR DELETE ON products_tax_policy FOR EACH ROW EXECUTE FUNCTION products_immutable_history();
CREATE TABLE products_rate (
 sku_id uuid PRIMARY KEY REFERENCES products_sku(id) ON DELETE RESTRICT,
 purchase_minor bigint CHECK(purchase_minor>=0),
 sale_minor bigint CHECK(sale_minor>0),
 minimum_minor bigint CHECK(minimum_minor>=0),
 mrp_minor bigint CHECK(mrp_minor>=0),
 discount_applicable boolean,
 tax_class_id uuid REFERENCES products_tax_class(id) ON DELETE RESTRICT,
 version bigint NOT NULL DEFAULT 1 CHECK(version>0),
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 CHECK((sale_minor IS NULL AND minimum_minor IS NULL) OR (sale_minor IS NOT NULL AND minimum_minor IS NOT NULL AND sale_minor>=minimum_minor))
);
CREATE INDEX products_rate_tax_class_idx ON products_rate(tax_class_id,sku_id);
CREATE FUNCTION products_protect_rate() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Product rate history must be retained' USING ERRCODE='23514'; END IF;
 IF NEW.sku_id IS DISTINCT FROM OLD.sku_id OR NEW.version<>OLD.version+1 OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
  RAISE EXCEPTION 'Product rate identity or revision cannot be changed' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END;
$$;
CREATE TRIGGER products_rate_guard BEFORE UPDATE OR DELETE ON products_rate FOR EACH ROW EXECUTE FUNCTION products_protect_rate();
ALTER TABLE products_operation DROP CONSTRAINT products_operation_action_key_check;
ALTER TABLE products_operation ADD CONSTRAINT products_operation_action_key_check CHECK(action_key IN ('products.master.create','products.master.edit','products.master.status','products.image.upload','products.pricing.edit','products.pricing.minimum_edit','products.cost.edit','products.tax.manage'));
ALTER TABLE products_audit DROP CONSTRAINT products_audit_action_key_check;
ALTER TABLE products_audit ADD CONSTRAINT products_audit_action_key_check CHECK(action_key IN ('products.master.create','products.master.edit','products.master.status','products.image.upload','products.pricing.edit','products.pricing.minimum_edit','products.cost.edit','products.tax.manage'));
ALTER TABLE products_operation DROP CONSTRAINT products_operation_target_kind_check;
ALTER TABLE products_operation ADD CONSTRAINT products_operation_target_kind_check CHECK(target_kind IN ('brand','group','category','tag','unit','family','sku','rate','tax_class'));
ALTER TABLE products_audit DROP CONSTRAINT products_audit_target_kind_check;
ALTER TABLE products_audit ADD CONSTRAINT products_audit_target_kind_check CHECK(target_kind IN ('brand','group','category','tag','unit','family','sku','rate','tax_class'));
`);}
export async function down(){throw new Error('Product pricing rollback requires approved backup and recovery.');}
