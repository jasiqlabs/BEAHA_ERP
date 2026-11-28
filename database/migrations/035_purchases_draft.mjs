// BE-08 US-001 draft-only persistence; no posting tables/actions, fiscal activation or stock writes.
export const config={transaction:true};
export async function up(knex){await knex.raw(String.raw`
CREATE TABLE purchases_supplier (
 id uuid PRIMARY KEY,
 name varchar(120) NOT NULL CHECK(name=btrim(name) AND name<>''),
 mobile varchar(32) CHECK(mobile IS NULL OR (mobile=btrim(mobile) AND mobile<>'')),
 address varchar(500) CHECK(address IS NULL OR (address=btrim(address) AND address<>'')),
 active boolean NOT NULL DEFAULT true,
 version bigint NOT NULL DEFAULT 1 CHECK(version>0),
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX purchases_supplier_name_order ON purchases_supplier(lower(name),id);
CREATE INDEX purchases_supplier_name_prefix ON purchases_supplier(lower(name) text_pattern_ops,id);
CREATE TABLE purchases_document (
 id uuid PRIMARY KEY,
 location_id uuid NOT NULL REFERENCES locations_location(id) ON DELETE RESTRICT,
 supplier_id uuid NOT NULL REFERENCES purchases_supplier(id) ON DELETE RESTRICT,
 supplier_invoice_display varchar(120) NOT NULL CHECK(supplier_invoice_display=btrim(supplier_invoice_display) AND supplier_invoice_display<>''),
 supplier_invoice_key varchar(120) GENERATED ALWAYS AS (lower(btrim(supplier_invoice_display))) STORED NOT NULL,
 invoice_date date NOT NULL CHECK(invoice_date>='0001-01-01'::date AND invoice_date<='9999-12-31'::date),
 state text NOT NULL DEFAULT 'DRAFT' CONSTRAINT purchases_document_draft_only CHECK(state='DRAFT'),
 supplier_registration_display varchar(120),
 place_of_supply_code varchar(80),
 version bigint NOT NULL DEFAULT 1 CHECK(version>0),
 created_by uuid NOT NULL REFERENCES identity_users(id) ON DELETE RESTRICT,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 CONSTRAINT purchases_document_unverified_facts CHECK(supplier_registration_display IS NULL AND place_of_supply_code IS NULL)
);
CREATE INDEX purchases_document_scope_date ON purchases_document(location_id,invoice_date DESC,state,id);
CREATE INDEX purchases_document_supplier_date ON purchases_document(supplier_id,invoice_date DESC,id);
CREATE TABLE purchases_line (
 id uuid PRIMARY KEY,
 document_id uuid NOT NULL REFERENCES purchases_document(id) ON DELETE RESTRICT,
 ordinal integer NOT NULL CHECK(ordinal BETWEEN 1 AND 100),
 sku_id uuid NOT NULL REFERENCES products_sku(id) ON DELETE RESTRICT,
 unit_id uuid NOT NULL REFERENCES products_unit(id) ON DELETE RESTRICT,
 entered_qty numeric(18,6) NOT NULL CHECK(entered_qty>0),
 base_qty numeric(18,6) NOT NULL CHECK(base_qty>0),
 numerator bigint NOT NULL CHECK(numerator>0),
 denominator bigint NOT NULL CHECK(denominator>0),
 unit_cost_minor bigint NOT NULL CHECK(unit_cost_minor>=0),
 discount_minor bigint NOT NULL CHECK(discount_minor>=0),
 UNIQUE(document_id,ordinal),
 CONSTRAINT purchases_line_conversion_exact CHECK(entered_qty*numerator=base_qty*denominator),
 CONSTRAINT purchases_line_discount_bound CHECK(discount_minor<=entered_qty*unit_cost_minor)
);
CREATE INDEX purchases_line_sku ON purchases_line(sku_id);
CREATE INDEX purchases_line_unit ON purchases_line(unit_id);
CREATE TABLE purchases_line_serial (
 id uuid PRIMARY KEY,
 line_id uuid NOT NULL REFERENCES purchases_line(id) ON DELETE RESTRICT,
 serial_display varchar(120) NOT NULL CHECK(serial_display=btrim(serial_display) AND serial_display<>''),
 normalized_serial varchar(120) GENERATED ALWAYS AS (lower(btrim(serial_display))) STORED NOT NULL,
 imeis jsonb NOT NULL CHECK(jsonb_typeof(imeis)='array'),
 UNIQUE(line_id,normalized_serial)
);
CREATE TABLE purchases_payment_draft (
 document_id uuid NOT NULL REFERENCES purchases_document(id) ON DELETE RESTRICT,
 ordinal integer NOT NULL CHECK(ordinal>0),
 amount_minor bigint NOT NULL CHECK(amount_minor>0),
 mode_label varchar(80) NOT NULL CHECK(mode_label=btrim(mode_label) AND mode_label<>''),
 reference varchar(120) CHECK(reference IS NULL OR (reference=btrim(reference) AND reference<>'')),
 PRIMARY KEY(document_id,ordinal)
);
CREATE TABLE purchases_operation (
 actor_id uuid NOT NULL REFERENCES identity_users(id) ON DELETE RESTRICT,
 action_key text NOT NULL CHECK(action_key IN ('suppliers.create','suppliers.edit','suppliers.status','purchases.create','purchases.edit')),
 request_key uuid NOT NULL,
 location_id uuid REFERENCES locations_location(id) ON DELETE RESTRICT,
 payload_digest bytea NOT NULL CHECK(octet_length(payload_digest)=32),
 result_ref uuid NOT NULL,
 result_version bigint NOT NULL CHECK(result_version>0),
 completed_at timestamptz NOT NULL DEFAULT now(),
 CHECK(action_key NOT IN ('purchases.create','purchases.edit') OR location_id IS NOT NULL),
 PRIMARY KEY(actor_id,action_key,request_key)
);
CREATE TABLE purchases_audit (
 id uuid PRIMARY KEY,
 actor_id uuid NOT NULL REFERENCES identity_users(id) ON DELETE RESTRICT,
 action_key text NOT NULL CHECK(action_key IN ('suppliers.create','suppliers.edit','suppliers.status','purchases.create','purchases.edit')),
 target_ref uuid NOT NULL,
 location_id uuid REFERENCES locations_location(id) ON DELETE RESTRICT,
 request_key uuid NOT NULL,
 safe_changes jsonb NOT NULL CHECK(jsonb_typeof(safe_changes)='object'),
 occurred_at timestamptz NOT NULL DEFAULT now(),
 CHECK(action_key NOT IN ('purchases.create','purchases.edit') OR location_id IS NOT NULL)
);
CREATE INDEX purchases_audit_target_time ON purchases_audit(target_ref,occurred_at DESC,id);
CREATE FUNCTION purchases_protect_supplier() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Supplier history must be retained' USING ERRCODE='23514'; END IF;
 IF NEW.id IS DISTINCT FROM OLD.id OR NEW.created_at IS DISTINCT FROM OLD.created_at OR NEW.version<=OLD.version THEN
  RAISE EXCEPTION 'Supplier identity or revision is protected' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END;
$$;
CREATE TRIGGER purchases_supplier_protect BEFORE UPDATE OR DELETE ON purchases_supplier FOR EACH ROW EXECUTE FUNCTION purchases_protect_supplier();
CREATE FUNCTION purchases_protect_document() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Purchase history must be retained' USING ERRCODE='23514'; END IF;
 IF NEW.id IS DISTINCT FROM OLD.id OR NEW.location_id IS DISTINCT FROM OLD.location_id OR NEW.created_by IS DISTINCT FROM OLD.created_by
 OR NEW.created_at IS DISTINCT FROM OLD.created_at OR NEW.version<=OLD.version THEN
  RAISE EXCEPTION 'Purchase origin or revision is protected' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END;
$$;
CREATE TRIGGER purchases_document_protect BEFORE UPDATE OR DELETE ON purchases_document FOR EACH ROW EXECUTE FUNCTION purchases_protect_document();
CREATE FUNCTION purchases_protect_draft_child() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
DECLARE document_ref uuid; line_ref uuid; current_state text;
BEGIN
 IF TG_TABLE_NAME='purchases_line_serial' THEN
  IF TG_OP='UPDATE' AND NEW.line_id IS DISTINCT FROM OLD.line_id THEN RAISE EXCEPTION 'Purchase line origin is protected' USING ERRCODE='23514'; END IF;
  IF TG_OP='DELETE' THEN line_ref:=OLD.line_id; ELSE line_ref:=NEW.line_id; END IF;
  SELECT document_id INTO document_ref FROM purchases_line WHERE id=line_ref;
 ELSE
  IF TG_OP='UPDATE' AND NEW.document_id IS DISTINCT FROM OLD.document_id THEN RAISE EXCEPTION 'Purchase origin is protected' USING ERRCODE='23514'; END IF;
  IF TG_OP='DELETE' THEN document_ref:=OLD.document_id; ELSE document_ref:=NEW.document_id; END IF;
 END IF;
 SELECT state INTO current_state FROM purchases_document WHERE id=document_ref FOR UPDATE;
 IF current_state IS DISTINCT FROM 'DRAFT' THEN RAISE EXCEPTION 'Only a current draft can be changed' USING ERRCODE='23514'; END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF;
 RETURN NEW;
END;
$$;
CREATE TRIGGER purchases_line_draft_guard BEFORE INSERT OR UPDATE OR DELETE ON purchases_line FOR EACH ROW EXECUTE FUNCTION purchases_protect_draft_child();
CREATE TRIGGER purchases_serial_draft_guard BEFORE INSERT OR UPDATE OR DELETE ON purchases_line_serial FOR EACH ROW EXECUTE FUNCTION purchases_protect_draft_child();
CREATE TRIGGER purchases_payment_draft_guard BEFORE INSERT OR UPDATE OR DELETE ON purchases_payment_draft FOR EACH ROW EXECUTE FUNCTION purchases_protect_draft_child();
CREATE FUNCTION purchases_immutable_history() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN RAISE EXCEPTION 'Purchase operation and audit history are immutable' USING ERRCODE='23514'; END;
$$;
CREATE TRIGGER purchases_operation_protect BEFORE UPDATE OR DELETE ON purchases_operation FOR EACH ROW EXECUTE FUNCTION purchases_immutable_history();
CREATE TRIGGER purchases_audit_protect BEFORE UPDATE OR DELETE ON purchases_audit FOR EACH ROW EXECUTE FUNCTION purchases_immutable_history();
`);}
export async function down(){throw new Error('Purchase draft schema rollback requires approved backup and recovery.');}
