// BE-05 US-001: central product masters, family/SKU, exact units and audit/receipt. No action registration yet.
export const config={transaction:true};
export async function up(knex){await knex.raw(String.raw`
CREATE TABLE products_brand (
 id uuid PRIMARY KEY,
 name varchar(120) NOT NULL CHECK(name=btrim(name) AND name<>''),
 name_key text GENERATED ALWAYS AS (lower(btrim(name))) STORED UNIQUE,
 active boolean NOT NULL DEFAULT true,
 version bigint NOT NULL DEFAULT 1 CHECK(version>0),
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE products_group (
 id uuid PRIMARY KEY,
 name varchar(120) NOT NULL CHECK(name=btrim(name) AND name<>''),
 name_key text GENERATED ALWAYS AS (lower(btrim(name))) STORED UNIQUE,
 active boolean NOT NULL DEFAULT true,
 version bigint NOT NULL DEFAULT 1 CHECK(version>0),
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE products_category (
 id uuid PRIMARY KEY,
 name varchar(120) NOT NULL CHECK(name=btrim(name) AND name<>''),
 name_key text GENERATED ALWAYS AS (lower(btrim(name))) STORED UNIQUE,
 active boolean NOT NULL DEFAULT true,
 version bigint NOT NULL DEFAULT 1 CHECK(version>0),
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE products_tag (
 id uuid PRIMARY KEY,
 name varchar(120) NOT NULL CHECK(name=btrim(name) AND name<>''),
 name_key text GENERATED ALWAYS AS (lower(btrim(name))) STORED UNIQUE,
 active boolean NOT NULL DEFAULT true,
 version bigint NOT NULL DEFAULT 1 CHECK(version>0),
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE products_unit (
 id uuid PRIMARY KEY,
 name varchar(80) NOT NULL CHECK(name=btrim(name) AND name<>''),
 name_key text GENERATED ALWAYS AS (lower(btrim(name))) STORED UNIQUE,
 abbreviation varchar(16) NOT NULL CHECK(abbreviation=btrim(abbreviation) AND abbreviation<>''),
 active boolean NOT NULL DEFAULT true,
 version bigint NOT NULL DEFAULT 1 CHECK(version>0),
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE products_family (
 id uuid PRIMARY KEY,
 name varchar(160) NOT NULL CHECK(name=btrim(name) AND name<>''),
 kind text NOT NULL CHECK(kind IN ('GOODS','SERVICE')),
 brand_id uuid REFERENCES products_brand(id) ON DELETE RESTRICT,
 group_id uuid REFERENCES products_group(id) ON DELETE RESTRICT,
 category_id uuid REFERENCES products_category(id) ON DELETE RESTRICT,
 base_unit_id uuid NOT NULL REFERENCES products_unit(id) ON DELETE RESTRICT,
 serialized boolean NOT NULL,
 hsn varchar(16) CHECK(hsn IS NULL OR (hsn=btrim(hsn) AND hsn<>'')),
 description text CHECK(description IS NULL OR char_length(description)<=10000),
 active boolean NOT NULL DEFAULT true,
 version bigint NOT NULL DEFAULT 1 CHECK(version>0),
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 CHECK(kind<>'SERVICE' OR NOT serialized)
);
CREATE TABLE products_family_tag (
 family_id uuid NOT NULL REFERENCES products_family(id) ON DELETE RESTRICT,
 tag_id uuid NOT NULL REFERENCES products_tag(id) ON DELETE RESTRICT,
 PRIMARY KEY(family_id,tag_id)
);
CREATE TABLE products_family_unit (
 family_id uuid NOT NULL REFERENCES products_family(id) ON DELETE RESTRICT,
 unit_id uuid NOT NULL REFERENCES products_unit(id) ON DELETE RESTRICT,
 numerator bigint NOT NULL CHECK(numerator>0),
 denominator bigint NOT NULL CHECK(denominator>0),
 PRIMARY KEY(family_id,unit_id),
 CHECK(gcd(numerator,denominator)=1)
);
CREATE FUNCTION products_variant_key(attrs jsonb) RETURNS text LANGUAGE sql IMMUTABLE STRICT SET search_path=pg_catalog,public AS $$
 SELECT CASE WHEN jsonb_typeof(attrs)='object' THEN
   (SELECT '{'||coalesce(string_agg(to_json(k)::text||':'||v::text,',' ORDER BY k COLLATE "C"),'')||'}' FROM jsonb_each(attrs) AS a(k,v))
 ELSE NULL END
$$;
CREATE FUNCTION products_variant_valid(attrs jsonb) RETURNS boolean LANGUAGE sql IMMUTABLE STRICT SET search_path=pg_catalog,public AS $$
 SELECT CASE WHEN jsonb_typeof(attrs)='object' THEN
  (SELECT count(*)<=10 AND coalesce(bool_and(k<>'' AND btrim(k)=k AND jsonb_typeof(v)='string' AND (v #>> '{}')<>'' AND btrim(v #>> '{}')=(v #>> '{}')),true) FROM jsonb_each(attrs) AS a(k,v))
 ELSE false END
$$;
CREATE TABLE products_sku (
 id uuid PRIMARY KEY,
 family_id uuid NOT NULL REFERENCES products_family(id) ON DELETE RESTRICT,
 attributes jsonb NOT NULL CHECK(products_variant_valid(attributes)),
 attribute_key text GENERATED ALWAYS AS (products_variant_key(attributes)) STORED NOT NULL,
 item_code varchar(80) NOT NULL CHECK(item_code=btrim(item_code) AND item_code<>''),
 item_code_key text GENERATED ALWAYS AS (lower(btrim(item_code))) STORED NOT NULL UNIQUE,
 barcode varchar(120) CHECK(barcode IS NULL OR (barcode=btrim(barcode) AND barcode<>'')),
 barcode_key text GENERATED ALWAYS AS (btrim(barcode)) STORED UNIQUE,
 active boolean NOT NULL DEFAULT true,
 version bigint NOT NULL DEFAULT 1 CHECK(version>0),
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 CONSTRAINT products_sku_variant_key_size CHECK(octet_length(attribute_key)<=2000),
 UNIQUE(family_id,attribute_key), UNIQUE(id,family_id)
);
CREATE INDEX products_family_name_idx ON products_family(lower(name),id);
CREATE INDEX products_family_brand_idx ON products_family(brand_id,active,id);
CREATE INDEX products_family_category_idx ON products_family(category_id,active,id);
CREATE INDEX products_family_group_idx ON products_family(group_id,active,id);
CREATE INDEX products_family_tag_ref_idx ON products_family_tag(tag_id,family_id);
CREATE INDEX products_family_unit_ref_idx ON products_family_unit(unit_id,family_id);
CREATE INDEX products_sku_family_active_idx ON products_sku(family_id,active,id);
CREATE INDEX products_sku_item_prefix_idx ON products_sku(item_code_key text_pattern_ops);
CREATE INDEX products_sku_barcode_prefix_idx ON products_sku(barcode_key text_pattern_ops);
CREATE TABLE products_operation (
 actor_id uuid NOT NULL REFERENCES identity_users(id) ON DELETE RESTRICT,
 action_key text NOT NULL CHECK(action_key IN ('products.master.create','products.master.edit','products.master.status')),
 request_key uuid NOT NULL,
 context_id uuid REFERENCES locations_location(id) ON DELETE RESTRICT CHECK(context_id IS NULL),
 digest bytea NOT NULL CHECK(octet_length(digest)=32),
 target_kind text NOT NULL CHECK(target_kind IN ('brand','group','category','tag','unit','family','sku')),
 target_ref uuid NOT NULL,
 target_version bigint NOT NULL CHECK(target_version>0),
 completed_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(actor_id,action_key,request_key)
);
CREATE TABLE products_audit (
 id uuid PRIMARY KEY,
 actor_id uuid NOT NULL REFERENCES identity_users(id) ON DELETE RESTRICT,
 action_key text NOT NULL CHECK(action_key IN ('products.master.create','products.master.edit','products.master.status')),
 target_kind text NOT NULL CHECK(target_kind IN ('brand','group','category','tag','unit','family','sku')),
 target_ref uuid NOT NULL,
 context_id uuid REFERENCES locations_location(id) ON DELETE RESTRICT CHECK(context_id IS NULL),
 request_key uuid NOT NULL,
 occurred_at timestamptz NOT NULL DEFAULT now(),
 safe_changes jsonb NOT NULL CHECK(jsonb_typeof(safe_changes)='object')
);
CREATE INDEX products_audit_target_idx ON products_audit(target_kind,target_ref,occurred_at DESC,id);
CREATE FUNCTION products_protect_version() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Product history must be retained' USING ERRCODE='23514'; END IF;
 IF NEW.id IS DISTINCT FROM OLD.id OR NEW.version<=OLD.version OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
  RAISE EXCEPTION 'Product identity or revision cannot be changed' USING ERRCODE='23514';
 END IF;
 IF TG_TABLE_NAME='products_sku' THEN
  IF NEW.family_id IS DISTINCT FROM OLD.family_id THEN RAISE EXCEPTION 'SKU family cannot be changed' USING ERRCODE='23514'; END IF;
 END IF;
 RETURN NEW;
END;
$$;
CREATE TRIGGER products_brand_guard BEFORE UPDATE OR DELETE ON products_brand FOR EACH ROW EXECUTE FUNCTION products_protect_version();
CREATE TRIGGER products_group_guard BEFORE UPDATE OR DELETE ON products_group FOR EACH ROW EXECUTE FUNCTION products_protect_version();
CREATE TRIGGER products_category_guard BEFORE UPDATE OR DELETE ON products_category FOR EACH ROW EXECUTE FUNCTION products_protect_version();
CREATE TRIGGER products_tag_guard BEFORE UPDATE OR DELETE ON products_tag FOR EACH ROW EXECUTE FUNCTION products_protect_version();
CREATE TRIGGER products_unit_guard BEFORE UPDATE OR DELETE ON products_unit FOR EACH ROW EXECUTE FUNCTION products_protect_version();
CREATE TRIGGER products_family_guard BEFORE UPDATE OR DELETE ON products_family FOR EACH ROW EXECUTE FUNCTION products_protect_version();
CREATE TRIGGER products_sku_guard BEFORE UPDATE OR DELETE ON products_sku FOR EACH ROW EXECUTE FUNCTION products_protect_version();
CREATE FUNCTION products_assert_family() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
DECLARE target uuid;
BEGIN
 IF TG_TABLE_NAME='products_family' THEN target:=NEW.id;
 ELSIF TG_OP='DELETE' THEN target:=OLD.family_id;
 ELSE target:=NEW.family_id;
 END IF;
 IF EXISTS(SELECT 1 FROM products_family f WHERE f.id=target AND
   (NOT EXISTS(SELECT 1 FROM products_family_unit u WHERE u.family_id=f.id AND u.unit_id=f.base_unit_id AND u.numerator=1 AND u.denominator=1)
   OR NOT EXISTS(SELECT 1 FROM products_sku s WHERE s.family_id=f.id))) THEN
  RAISE EXCEPTION 'Product requires a base unit and sellable SKU' USING ERRCODE='23514';
 END IF;
 RETURN NULL;
END;
$$;
CREATE CONSTRAINT TRIGGER products_family_integrity AFTER INSERT OR UPDATE ON products_family DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION products_assert_family();
CREATE CONSTRAINT TRIGGER products_family_unit_integrity AFTER INSERT OR UPDATE OR DELETE ON products_family_unit DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION products_assert_family();
CREATE FUNCTION products_immutable_history() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
 RAISE EXCEPTION 'Product operation and audit history are immutable' USING ERRCODE='23514';
END;
$$;
CREATE TRIGGER products_operation_guard BEFORE UPDATE OR DELETE ON products_operation FOR EACH ROW EXECUTE FUNCTION products_immutable_history();
CREATE TRIGGER products_audit_guard BEFORE UPDATE OR DELETE ON products_audit FOR EACH ROW EXECUTE FUNCTION products_immutable_history();
`);}
export async function down(){throw new Error('Product master rollback requires approved backup and recovery.');}
