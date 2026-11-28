// BE-07 US-001: authoritative stock/physical identities and immutable manual inward journal.
// Other approved transition shapes are constrained here; no later action/route is delivered by this migration.
export const config={transaction:true};
export async function up(knex){await knex.raw(String.raw`
CREATE TABLE inventory_balance (
 location_id uuid NOT NULL REFERENCES locations_location(id) ON DELETE RESTRICT,
 sku_id uuid NOT NULL REFERENCES products_sku(id) ON DELETE RESTRICT,
 available_qty numeric(18,6) NOT NULL CHECK(available_qty>=0),
 version bigint NOT NULL DEFAULT 1 CHECK(version>0),
 PRIMARY KEY(location_id,sku_id)
);
CREATE TABLE inventory_unit (
 id uuid PRIMARY KEY,
 sku_id uuid NOT NULL,
 base_product_id uuid NOT NULL,
 serial_display varchar(120) NOT NULL CHECK(serial_display=btrim(serial_display) AND serial_display<>''),
 serial_key text GENERATED ALWAYS AS (lower(btrim(serial_display))) STORED NOT NULL,
 manufacturer_namespace varchar(120),
 manufacturer_serial_key varchar(120),
 state text NOT NULL CHECK(state IN ('AVAILABLE','IN_TRANSIT','SOLD','UNAVAILABLE')),
 location_id uuid REFERENCES locations_location(id) ON DELETE RESTRICT,
 transit_ref uuid,
 transit_line_ref uuid,
 transit_source_id uuid REFERENCES locations_location(id) ON DELETE RESTRICT,
 transit_destination_id uuid REFERENCES locations_location(id) ON DELETE RESTRICT,
 sold_sale_ref uuid,
 sold_line_ref uuid,
 unavailable_reason text,
 version bigint NOT NULL DEFAULT 1 CHECK(version>0),
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(sku_id,base_product_id) REFERENCES products_sku(id,family_id) ON DELETE RESTRICT,
 UNIQUE(id,sku_id),
 CONSTRAINT inventory_family_serial_unique UNIQUE(base_product_id,serial_key),
 CONSTRAINT inventory_manufacturer_serial_unique UNIQUE(manufacturer_namespace,manufacturer_serial_key),
 CHECK((manufacturer_namespace IS NULL AND manufacturer_serial_key IS NULL) OR
       (manufacturer_namespace IS NOT NULL AND manufacturer_serial_key IS NOT NULL AND manufacturer_namespace<>'' AND manufacturer_serial_key<>'')),
 CONSTRAINT inventory_unit_transit_shape CHECK((
  (state='IN_TRANSIT' AND location_id IS NULL AND transit_ref IS NOT NULL AND transit_line_ref IS NOT NULL AND transit_source_id IS NOT NULL AND transit_destination_id IS NOT NULL AND transit_source_id<>transit_destination_id)
  OR (state<>'IN_TRANSIT' AND location_id IS NOT NULL AND transit_ref IS NULL AND transit_line_ref IS NULL AND transit_source_id IS NULL AND transit_destination_id IS NULL)) IS TRUE),
 CONSTRAINT inventory_unit_sale_shape CHECK((
  (state='SOLD' AND sold_sale_ref IS NOT NULL AND sold_line_ref IS NOT NULL)
  OR (state<>'SOLD' AND sold_sale_ref IS NULL AND sold_line_ref IS NULL)) IS TRUE),
 CONSTRAINT inventory_unit_unavailable_shape CHECK((
  (state='UNAVAILABLE' AND unavailable_reason IN ('MANUAL_REMOVAL','SUPPLIER_RETURN','DAMAGED_RETURN'))
  OR (state<>'UNAVAILABLE' AND unavailable_reason IS NULL)) IS TRUE)
);
CREATE INDEX inventory_unit_location_state_sku ON inventory_unit(location_id,state,sku_id,id);
CREATE INDEX inventory_unit_sku_id ON inventory_unit(sku_id,id);
CREATE INDEX inventory_unit_serial_key ON inventory_unit(serial_key,id);
CREATE TABLE inventory_imei (
 imei char(15) PRIMARY KEY CONSTRAINT inventory_imei_digits CHECK(imei ~ '^[0-9]{15}$'),
 unit_id uuid NOT NULL REFERENCES inventory_unit(id) ON DELETE RESTRICT
);
CREATE INDEX inventory_imei_unit ON inventory_imei(unit_id,imei);
CREATE TABLE inventory_entry (
 id uuid PRIMARY KEY,
 number bigint GENERATED ALWAYS AS IDENTITY UNIQUE,
 location_id uuid NOT NULL REFERENCES locations_location(id) ON DELETE RESTRICT,
 kind text NOT NULL CHECK(kind IN ('INWARD','OUTWARD')),
 reason varchar(500) NOT NULL CHECK(reason=btrim(reason) AND reason<>''),
 actor_id uuid NOT NULL REFERENCES identity_users(id) ON DELETE RESTRICT,
 occurred_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE inventory_entry_line (
 id uuid PRIMARY KEY,
 entry_id uuid NOT NULL REFERENCES inventory_entry(id) ON DELETE RESTRICT,
 sku_id uuid NOT NULL REFERENCES products_sku(id) ON DELETE RESTRICT,
 unit_id uuid NOT NULL REFERENCES products_unit(id) ON DELETE RESTRICT,
 sku_name varchar(300) NOT NULL CHECK(sku_name<>''),
 unit_label varchar(80) NOT NULL CHECK(unit_label<>''),
 entered_qty numeric(18,6) NOT NULL CHECK(entered_qty>0),
 base_qty numeric(18,6) NOT NULL CHECK(base_qty>0),
 numerator bigint NOT NULL CHECK(numerator>0),
 denominator bigint NOT NULL CHECK(denominator>0),
 family_version bigint NOT NULL CHECK(family_version>0),
 sku_version bigint NOT NULL CHECK(sku_version>0),
 CONSTRAINT inventory_entry_conversion_exact CHECK(entered_qty*numerator=base_qty*denominator)
);
CREATE INDEX inventory_entry_line_entry ON inventory_entry_line(entry_id,id);
CREATE TABLE inventory_movement (
 id uuid PRIMARY KEY,
 logical_key bytea NOT NULL CONSTRAINT inventory_logical_key_unique UNIQUE CHECK(octet_length(logical_key)=32),
 source_kind text NOT NULL CHECK(source_kind IN ('MANUAL_INWARD','MANUAL_OUTWARD','PURCHASE','STN_DISPATCH','STN_RECEIPT','SALE','SALES_RETURN','PURCHASE_RETURN')),
 source_ref uuid NOT NULL,
 line_ref uuid NOT NULL,
 unit_id uuid,
 sku_id uuid NOT NULL REFERENCES products_sku(id) ON DELETE RESTRICT,
 location_id uuid NOT NULL REFERENCES locations_location(id) ON DELETE RESTRICT,
 base_qty numeric(18,6) NOT NULL CHECK(base_qty>0),
 available_delta numeric(18,6) NOT NULL,
 from_state text,
 to_state text,
 reason varchar(500) NOT NULL CHECK(reason=btrim(reason) AND reason<>''),
 actor_id uuid NOT NULL REFERENCES identity_users(id) ON DELETE RESTRICT,
 occurred_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 payload_digest bytea NOT NULL CHECK(octet_length(payload_digest)=32),
 FOREIGN KEY(unit_id,sku_id) REFERENCES inventory_unit(id,sku_id) ON DELETE RESTRICT,
 CONSTRAINT inventory_movement_delta CHECK((
  (source_kind IN ('MANUAL_INWARD','PURCHASE','STN_RECEIPT') AND available_delta=base_qty)
  OR (source_kind IN ('MANUAL_OUTWARD','PURCHASE_RETURN','STN_DISPATCH','SALE') AND available_delta=-base_qty)
  OR (source_kind='SALES_RETURN' AND available_delta IN (0,base_qty))) IS TRUE),
 CONSTRAINT inventory_movement_state CHECK((
  (unit_id IS NULL AND from_state IS NULL AND to_state IS NULL)
  OR (unit_id IS NOT NULL AND base_qty=1 AND (
   (source_kind IN ('MANUAL_INWARD','PURCHASE') AND from_state IS NULL AND to_state='AVAILABLE')
   OR (source_kind IN ('MANUAL_OUTWARD','PURCHASE_RETURN') AND from_state='AVAILABLE' AND to_state='UNAVAILABLE')
   OR (source_kind='STN_DISPATCH' AND from_state='AVAILABLE' AND to_state='IN_TRANSIT')
   OR (source_kind='STN_RECEIPT' AND from_state='IN_TRANSIT' AND to_state='AVAILABLE')
   OR (source_kind='SALE' AND from_state='AVAILABLE' AND to_state='SOLD')
   OR (source_kind='SALES_RETURN' AND from_state='SOLD' AND ((to_state='AVAILABLE' AND available_delta=1) OR (to_state='UNAVAILABLE' AND available_delta=0)))
  ))) IS TRUE)
);
-- Enforce the canonical identity tuple as well as its digest, including aggregate (NULL) units.
CREATE UNIQUE INDEX inventory_movement_identity ON inventory_movement(source_kind,source_ref,line_ref,unit_id) NULLS NOT DISTINCT;
CREATE INDEX inventory_movement_location_sku_time ON inventory_movement(location_id,sku_id,occurred_at DESC,id);
CREATE INDEX inventory_movement_unit_time ON inventory_movement(unit_id,occurred_at DESC,id);
CREATE INDEX inventory_movement_sku_time ON inventory_movement(sku_id,occurred_at DESC,id);
CREATE TABLE inventory_operation (
 actor_id uuid NOT NULL REFERENCES identity_users(id) ON DELETE RESTRICT,
 action_key text NOT NULL CHECK(action_key IN ('inventory.inward','inventory.outward','inventory.serial.photo_edit')),
 request_key uuid NOT NULL,
 location_id uuid NOT NULL REFERENCES locations_location(id) ON DELETE RESTRICT,
 payload_digest bytea NOT NULL CHECK(octet_length(payload_digest)=32),
 result_ref uuid NOT NULL,
 result_version bigint NOT NULL CHECK(result_version>0),
 completed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(actor_id,action_key,request_key)
);
CREATE TABLE inventory_audit (
 id uuid PRIMARY KEY,
 actor_id uuid NOT NULL REFERENCES identity_users(id) ON DELETE RESTRICT,
 action_key text NOT NULL CHECK(action_key IN ('inventory.inward','inventory.outward','inventory.serial.photo_edit','inventory.serial.photo_upload')),
 location_id uuid NOT NULL REFERENCES locations_location(id) ON DELETE RESTRICT,
 source_ref uuid NOT NULL,
 request_key uuid NOT NULL,
 safe_changes jsonb NOT NULL CHECK(jsonb_typeof(safe_changes)='object'),
 occurred_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX inventory_audit_source_time ON inventory_audit(source_ref,occurred_at,id);
CREATE FUNCTION inventory_immutable() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN RAISE EXCEPTION 'Posted inventory history is immutable' USING ERRCODE='23514'; END;
$$;
CREATE TRIGGER inventory_movement_immutable BEFORE UPDATE OR DELETE ON inventory_movement FOR EACH ROW EXECUTE FUNCTION inventory_immutable();
CREATE TRIGGER inventory_entry_immutable BEFORE UPDATE OR DELETE ON inventory_entry FOR EACH ROW EXECUTE FUNCTION inventory_immutable();
CREATE TRIGGER inventory_line_immutable BEFORE UPDATE OR DELETE ON inventory_entry_line FOR EACH ROW EXECUTE FUNCTION inventory_immutable();
CREATE TRIGGER inventory_imei_immutable BEFORE UPDATE OR DELETE ON inventory_imei FOR EACH ROW EXECUTE FUNCTION inventory_immutable();
CREATE TRIGGER inventory_operation_immutable BEFORE UPDATE OR DELETE ON inventory_operation FOR EACH ROW EXECUTE FUNCTION inventory_immutable();
CREATE TRIGGER inventory_audit_immutable BEFORE UPDATE OR DELETE ON inventory_audit FOR EACH ROW EXECUTE FUNCTION inventory_immutable();
CREATE FUNCTION inventory_protect_balance() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Stock balance history must be retained' USING ERRCODE='23514'; END IF;
 IF NEW.location_id IS DISTINCT FROM OLD.location_id OR NEW.sku_id IS DISTINCT FROM OLD.sku_id OR NEW.version<=OLD.version THEN
  RAISE EXCEPTION 'Stock balance identity and version are protected' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END;
$$;
CREATE TRIGGER inventory_balance_protect BEFORE UPDATE OR DELETE ON inventory_balance FOR EACH ROW EXECUTE FUNCTION inventory_protect_balance();
CREATE FUNCTION inventory_protect_unit() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Physical stock identity must be retained' USING ERRCODE='23514'; END IF;
 IF NEW.id IS DISTINCT FROM OLD.id OR NEW.sku_id IS DISTINCT FROM OLD.sku_id OR NEW.base_product_id IS DISTINCT FROM OLD.base_product_id
 OR NEW.serial_display IS DISTINCT FROM OLD.serial_display OR NEW.manufacturer_namespace IS DISTINCT FROM OLD.manufacturer_namespace
 OR NEW.manufacturer_serial_key IS DISTINCT FROM OLD.manufacturer_serial_key OR NEW.created_at IS DISTINCT FROM OLD.created_at OR NEW.version<=OLD.version THEN
  RAISE EXCEPTION 'Physical stock identity and revision are protected' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END;
$$;
CREATE TRIGGER inventory_unit_protect BEFORE UPDATE OR DELETE ON inventory_unit FOR EACH ROW EXECUTE FUNCTION inventory_protect_unit();
`);}
export async function down(){throw new Error('Inventory rollback requires approved backup and recovery.');}
