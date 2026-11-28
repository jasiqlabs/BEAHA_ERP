// BE12 US001 schema candidate. Registration/privileges/readiness are separate
// owner integration checkpoints; do not apply this migration during source authoring.
export const config={transaction:true};
export async function up(knex){await knex.raw(String.raw`
CREATE TABLE delivery_type (
 id uuid PRIMARY KEY,
 name varchar(80) NOT NULL CHECK(name=btrim(name) AND length(name)>0),
 name_key text GENERATED ALWAYS AS (lower(btrim(name))) STORED UNIQUE,
 active boolean NOT NULL,
 version bigint NOT NULL CHECK(version>0)
);
CREATE TABLE delivery_photo (
 id uuid PRIMARY KEY,actor_id uuid NOT NULL REFERENCES identity_users(id) ON DELETE RESTRICT,
 branch_id uuid NOT NULL,branch_type text NOT NULL DEFAULT 'BRANCH' CHECK(branch_type='BRANCH'),
 FOREIGN KEY(branch_id,branch_type) REFERENCES locations_location(id,type) ON DELETE RESTRICT,
 storage_ref uuid NOT NULL UNIQUE,
 content_sha256 bytea NOT NULL CHECK(octet_length(content_sha256)=32),
 content_type text NOT NULL CHECK(content_type IN ('image/jpeg','image/png')),
 byte_size integer NOT NULL CHECK(byte_size BETWEEN 1 AND 5242880),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),expires_at timestamptz NOT NULL,
 stored_at timestamptz,bound_at timestamptz,bound_booking_id uuid,
 deletion_claimed_at timestamptz,deleted_at timestamptz,cleanup_lease_until timestamptz,cleanup_lease_key uuid,
 CHECK(expires_at>created_at),
 CHECK(stored_at IS NULL OR (stored_at>=created_at AND stored_at<expires_at)),
 CHECK((cleanup_lease_until IS NULL)=(cleanup_lease_key IS NULL)),
 CHECK(cleanup_lease_until IS NULL OR (deletion_claimed_at IS NOT NULL AND bound_at IS NULL AND deleted_at IS NULL)),
 CHECK((bound_at IS NULL)=(bound_booking_id IS NULL)),
 CHECK(bound_at IS NULL OR (stored_at IS NOT NULL AND stored_at<=bound_at AND bound_at<expires_at AND deletion_claimed_at IS NULL AND deleted_at IS NULL)),
 CHECK(deletion_claimed_at IS NULL OR (bound_at IS NULL AND deletion_claimed_at>=expires_at)),
 CHECK(deleted_at IS NULL OR (deletion_claimed_at IS NOT NULL AND deleted_at>=deletion_claimed_at)),
 UNIQUE(id,branch_id)
);
CREATE SEQUENCE delivery_booking_number_seq AS bigint MINVALUE 1 NO CYCLE;
CREATE TABLE delivery_booking (
 id uuid PRIMARY KEY,number bigint NOT NULL DEFAULT nextval('delivery_booking_number_seq') UNIQUE CHECK(number>0),
 branch_id uuid NOT NULL,branch_type text NOT NULL DEFAULT 'BRANCH' CHECK(branch_type='BRANCH'),
 FOREIGN KEY(branch_id,branch_type) REFERENCES locations_location(id,type) ON DELETE RESTRICT,
 customer_id uuid REFERENCES customers_customer(id) ON DELETE RESTRICT,
 customer_name varchar(120) NOT NULL CHECK(length(btrim(customer_name))>0),
 mobile_e164 varchar(13) NOT NULL CHECK(mobile_e164~'^\\+91[6-9][0-9]{9}$'),
 address varchar(500) NOT NULL CHECK(length(btrim(address))>0),delivery_date date NOT NULL,
 type_id uuid NOT NULL REFERENCES delivery_type(id) ON DELETE RESTRICT,
 type_name_snapshot varchar(80) NOT NULL CHECK(length(btrim(type_name_snapshot))>0),
 instructions varchar(1000),photo_id uuid UNIQUE,source_sale_ref uuid UNIQUE,
 FOREIGN KEY(photo_id,branch_id) REFERENCES delivery_photo(id,branch_id) ON DELETE RESTRICT,
 state text NOT NULL CHECK(state IN ('PENDING','DISPATCHED','DELIVERED')),
 version bigint NOT NULL CHECK(version>0),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 created_by uuid NOT NULL REFERENCES identity_users(id) ON DELETE RESTRICT,
 CHECK(updated_at>=created_at),UNIQUE(id,branch_id)
);
ALTER SEQUENCE delivery_booking_number_seq OWNED BY delivery_booking.number;
ALTER TABLE delivery_photo ADD FOREIGN KEY(bound_booking_id,branch_id) REFERENCES delivery_booking(id,branch_id) ON DELETE RESTRICT;
CREATE TABLE delivery_status_history (
 id uuid PRIMARY KEY,booking_id uuid NOT NULL REFERENCES delivery_booking(id) ON DELETE RESTRICT,
 from_state text,to_state text NOT NULL,actor_id uuid NOT NULL REFERENCES identity_users(id) ON DELETE RESTRICT,
 at timestamptz NOT NULL DEFAULT clock_timestamp(),UNIQUE(booking_id,to_state),
 CHECK((from_state IS NULL AND to_state='PENDING') OR (from_state IS NOT NULL AND ((from_state='PENDING' AND to_state='DISPATCHED') OR (from_state='DISPATCHED' AND to_state='DELIVERED'))))
);
CREATE TABLE delivery_operation (
 actor_id uuid NOT NULL REFERENCES identity_users(id) ON DELETE RESTRICT,action_key text NOT NULL,request_key uuid NOT NULL,
 branch_id uuid REFERENCES locations_location(id) ON DELETE RESTRICT,
 payload_digest bytea NOT NULL CHECK(octet_length(payload_digest)=32),
 booking_id uuid,type_id uuid REFERENCES delivery_type(id) ON DELETE RESTRICT,
 result_version bigint NOT NULL CHECK(result_version>0),completed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(actor_id,action_key,request_key),UNIQUE(booking_id,result_version),UNIQUE(type_id,result_version),
 FOREIGN KEY(booking_id,branch_id) REFERENCES delivery_booking(id,branch_id) ON DELETE RESTRICT,
 CHECK((action_key='delivery.types.manage' AND type_id IS NOT NULL AND booking_id IS NULL AND branch_id IS NULL)
 OR (action_key IN ('delivery.bookings.create','delivery.bookings.edit') AND type_id IS NULL AND booking_id IS NOT NULL AND branch_id IS NOT NULL))
);
CREATE TABLE delivery_audit (
 id uuid PRIMARY KEY,actor_id uuid NOT NULL REFERENCES identity_users(id) ON DELETE RESTRICT,
 action_key text NOT NULL,target_kind text NOT NULL CHECK(target_kind IN ('TYPE','BOOKING','PHOTO')),
 target_ref uuid NOT NULL,branch_id uuid REFERENCES locations_location(id) ON DELETE RESTRICT,
 occurred_at timestamptz NOT NULL DEFAULT clock_timestamp(),request_key uuid NOT NULL,redacted_changes jsonb NOT NULL CHECK(jsonb_typeof(redacted_changes)='object'),
 UNIQUE(actor_id,action_key,request_key),
 CHECK((target_kind='TYPE' AND branch_id IS NULL) OR (target_kind IN ('BOOKING','PHOTO') AND branch_id IS NOT NULL))
);
CREATE INDEX delivery_booking_branch_date ON delivery_booking(branch_id,delivery_date DESC,id DESC);
CREATE INDEX delivery_booking_branch_state_date ON delivery_booking(branch_id,state,delivery_date DESC,id DESC);
CREATE INDEX delivery_booking_name_search ON delivery_booking(branch_id,lower(customer_name) text_pattern_ops);
CREATE INDEX delivery_history_booking_time ON delivery_status_history(booking_id,at,id);
CREATE INDEX delivery_photo_expiry ON delivery_photo(expires_at,id) WHERE bound_at IS NULL AND deleted_at IS NULL;
CREATE INDEX delivery_photo_actor_pending ON delivery_photo(actor_id,expires_at) WHERE bound_at IS NULL AND deleted_at IS NULL;
CREATE FUNCTION delivery_immutable() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN RAISE EXCEPTION 'Delivery history is immutable' USING ERRCODE='23514'; END; $$;
CREATE TRIGGER delivery_history_immutable BEFORE UPDATE OR DELETE ON delivery_status_history FOR EACH ROW EXECUTE FUNCTION delivery_immutable();
CREATE TRIGGER delivery_operation_immutable BEFORE UPDATE OR DELETE ON delivery_operation FOR EACH ROW EXECUTE FUNCTION delivery_immutable();
CREATE TRIGGER delivery_audit_immutable BEFORE UPDATE OR DELETE ON delivery_audit FOR EACH ROW EXECUTE FUNCTION delivery_immutable();
CREATE FUNCTION delivery_booking_guard() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Delivery booking must be retained' USING ERRCODE='23514'; END IF;
 IF TG_OP='INSERT' THEN
  IF NEW.state<>'PENDING' OR NEW.version<>1 THEN RAISE EXCEPTION 'Booking must start pending' USING ERRCODE='23514'; END IF;
 ELSE
  IF NEW.id<>OLD.id OR NEW.number<>OLD.number OR NEW.branch_id<>OLD.branch_id OR NEW.branch_type<>OLD.branch_type OR NEW.created_at<>OLD.created_at OR NEW.created_by<>OLD.created_by OR NEW.source_sale_ref IS DISTINCT FROM OLD.source_sale_ref OR NEW.version<>OLD.version+1 OR NEW.updated_at<OLD.updated_at
  THEN RAISE EXCEPTION 'Invalid booking revision' USING ERRCODE='23514'; END IF;
  IF OLD.state='DELIVERED' OR (OLD.state='DISPATCHED' AND NEW.state<>'DELIVERED') OR (OLD.state='PENDING' AND NEW.state NOT IN ('PENDING','DISPATCHED'))
  THEN RAISE EXCEPTION 'Invalid delivery state' USING ERRCODE='23514'; END IF;
  IF (OLD.state<>'PENDING' OR NEW.state<>OLD.state) AND ROW(NEW.customer_id,NEW.customer_name,NEW.mobile_e164,NEW.address,NEW.delivery_date,NEW.type_id,NEW.type_name_snapshot,NEW.instructions,NEW.photo_id)
    IS DISTINCT FROM ROW(OLD.customer_id,OLD.customer_name,OLD.mobile_e164,OLD.address,OLD.delivery_date,OLD.type_id,OLD.type_name_snapshot,OLD.instructions,OLD.photo_id)
  THEN RAISE EXCEPTION 'Dispatched booking facts are immutable' USING ERRCODE='23514'; END IF;
 END IF;
 IF NOT EXISTS(SELECT FROM locations_location WHERE id=NEW.branch_id AND type='BRANCH' AND active)
 THEN RAISE EXCEPTION 'Active delivery branch required' USING ERRCODE='23514'; END IF;
 IF TG_OP='INSERT' OR NEW.type_id IS DISTINCT FROM OLD.type_id THEN
  IF NOT EXISTS(SELECT FROM delivery_type WHERE id=NEW.type_id AND active AND name=NEW.type_name_snapshot)
  THEN RAISE EXCEPTION 'Active delivery type required' USING ERRCODE='23514'; END IF;
 ELSE
  IF NEW.type_name_snapshot<>OLD.type_name_snapshot THEN RAISE EXCEPTION 'Delivery type snapshot must be retained' USING ERRCODE='23514'; END IF;
 END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER delivery_booking_protect BEFORE INSERT OR UPDATE OR DELETE ON delivery_booking FOR EACH ROW EXECUTE FUNCTION delivery_booking_guard();
CREATE FUNCTION delivery_photo_guard() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Delivery photo metadata must be retained' USING ERRCODE='23514'; END IF;
 IF ROW(NEW.id,NEW.actor_id,NEW.branch_id,NEW.branch_type,NEW.storage_ref,NEW.content_sha256,NEW.content_type,NEW.byte_size,NEW.created_at,NEW.expires_at)
 IS DISTINCT FROM ROW(OLD.id,OLD.actor_id,OLD.branch_id,OLD.branch_type,OLD.storage_ref,OLD.content_sha256,OLD.content_type,OLD.byte_size,OLD.created_at,OLD.expires_at)
 OR (OLD.stored_at IS NOT NULL AND NEW.stored_at IS DISTINCT FROM OLD.stored_at)
 OR (OLD.bound_at IS NOT NULL AND ROW(NEW.bound_at,NEW.bound_booking_id) IS DISTINCT FROM ROW(OLD.bound_at,OLD.bound_booking_id))
 OR (OLD.deletion_claimed_at IS NOT NULL AND NEW.deletion_claimed_at IS DISTINCT FROM OLD.deletion_claimed_at)
 OR (OLD.deleted_at IS NOT NULL AND NEW.deleted_at IS DISTINCT FROM OLD.deleted_at)
 THEN RAISE EXCEPTION 'Invalid delivery photo lifecycle' USING ERRCODE='23514'; END IF;
 IF OLD.stored_at IS NULL AND NEW.stored_at IS NOT NULL AND (OLD.deletion_claimed_at IS NOT NULL OR OLD.expires_at<=clock_timestamp()) THEN RAISE EXCEPTION 'Photo stage expired or claimed' USING ERRCODE='23514'; END IF;
 IF OLD.bound_at IS NULL AND NEW.bound_at IS NOT NULL AND (OLD.stored_at IS NULL OR OLD.deletion_claimed_at IS NOT NULL OR OLD.expires_at<=clock_timestamp())
 THEN RAISE EXCEPTION 'Delivery photo stage unavailable' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER delivery_photo_protect BEFORE UPDATE OR DELETE ON delivery_photo FOR EACH ROW EXECUTE FUNCTION delivery_photo_guard();
CREATE FUNCTION delivery_type_guard() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Delivery type must be retained' USING ERRCODE='23514'; END IF;
 IF TG_OP='INSERT' THEN
  IF NEW.version<>1 THEN RAISE EXCEPTION 'Invalid delivery type revision' USING ERRCODE='23514'; END IF;
 ELSE
  IF NEW.id<>OLD.id OR NEW.version<>OLD.version+1 THEN RAISE EXCEPTION 'Invalid delivery type revision' USING ERRCODE='23514'; END IF;
 END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER delivery_type_protect BEFORE INSERT OR UPDATE OR DELETE ON delivery_type FOR EACH ROW EXECUTE FUNCTION delivery_type_guard();
CREATE FUNCTION delivery_status_guard() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
DECLARE b delivery_booking;
BEGIN
 SELECT * INTO b FROM delivery_booking WHERE id=NEW.booking_id FOR UPDATE;
 IF b.id IS NULL OR NEW.to_state<>b.state OR (NEW.to_state='PENDING' AND NEW.actor_id<>b.created_by)
 THEN RAISE EXCEPTION 'Delivery history does not match booking' USING ERRCODE='23514'; END IF;
 NEW.at:=clock_timestamp();
 RETURN NEW;
END; $$;
CREATE TRIGGER delivery_status_protect BEFORE INSERT ON delivery_status_history FOR EACH ROW EXECUTE FUNCTION delivery_status_guard();
CREATE FUNCTION delivery_photo_insert_guard() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
 IF NEW.bound_at IS NOT NULL OR NEW.bound_booking_id IS NOT NULL OR NEW.stored_at IS NOT NULL OR NEW.deletion_claimed_at IS NOT NULL OR NEW.deleted_at IS NOT NULL OR NEW.cleanup_lease_until IS NOT NULL OR NEW.cleanup_lease_key IS NOT NULL
 THEN RAISE EXCEPTION 'Photo must start as unbound stage' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER delivery_photo_initial BEFORE INSERT ON delivery_photo FOR EACH ROW EXECUTE FUNCTION delivery_photo_insert_guard();
CREATE FUNCTION delivery_photo_binding() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
 IF OLD.bound_at IS NULL AND NEW.bound_at IS NOT NULL AND NOT EXISTS(SELECT FROM delivery_booking WHERE id=NEW.bound_booking_id AND branch_id=NEW.branch_id AND photo_id=NEW.id AND state='PENDING')
 THEN RAISE EXCEPTION 'Delivery photo lacks current booking binding' USING ERRCODE='23514'; END IF;
 RETURN NULL;
END; $$;
CREATE CONSTRAINT TRIGGER delivery_photo_binding_reconciled AFTER UPDATE ON delivery_photo DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION delivery_photo_binding();
CREATE FUNCTION delivery_type_reconcile() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
 IF NOT EXISTS(SELECT FROM delivery_operation o JOIN delivery_audit a USING(actor_id,action_key,request_key)
 WHERE o.type_id=NEW.id AND o.result_version=NEW.version AND a.target_kind='TYPE' AND a.target_ref=NEW.id)
 THEN RAISE EXCEPTION 'Delivery type lacks operation evidence' USING ERRCODE='23514'; END IF;
 RETURN NULL;
END; $$;
CREATE CONSTRAINT TRIGGER delivery_type_reconciled AFTER INSERT OR UPDATE ON delivery_type DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION delivery_type_reconcile();
CREATE FUNCTION delivery_booking_reconcile() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
DECLARE b delivery_booking; h delivery_status_history;
BEGIN
 SELECT * INTO b FROM delivery_booking WHERE id=NEW.id;
 SELECT * INTO h FROM delivery_status_history WHERE booking_id=b.id AND to_state=b.state;
 IF h.id IS NULL OR (b.state='PENDING' AND h.actor_id<>b.created_by)
 THEN RAISE EXCEPTION 'Delivery booking lacks matching history' USING ERRCODE='23514'; END IF;
 IF NOT EXISTS(SELECT FROM delivery_operation o JOIN delivery_audit a USING(actor_id,action_key,request_key)
 WHERE o.booking_id=NEW.id AND o.branch_id=NEW.branch_id AND o.result_version=NEW.version AND a.target_kind='BOOKING' AND a.target_ref=NEW.id AND a.branch_id=NEW.branch_id)
 THEN RAISE EXCEPTION 'Delivery booking lacks operation evidence' USING ERRCODE='23514'; END IF;
 IF b.photo_id IS NOT NULL AND NOT EXISTS(SELECT FROM delivery_photo WHERE id=b.photo_id AND branch_id=b.branch_id AND bound_booking_id=b.id AND bound_at IS NOT NULL AND deleted_at IS NULL)
 THEN RAISE EXCEPTION 'Delivery booking photo is not bound' USING ERRCODE='23514'; END IF;
 RETURN NULL;
END; $$;
CREATE CONSTRAINT TRIGGER delivery_booking_reconciled AFTER INSERT OR UPDATE ON delivery_booking DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION delivery_booking_reconcile();
INSERT INTO identity_actions(action_key,label,module_key,feature_label,kind,delivered,scope_kind,sensitive) VALUES
('delivery.types.view','View delivery types','delivery','Delivery types','view',true,'organization',false),
('delivery.types.manage','Configure delivery types','delivery','Delivery types','action',true,'organization',true),
('delivery.bookings.view','View bookings','delivery','Bookings','view',true,'location',false),
('delivery.bookings.create','Create booking','delivery','Bookings','action',true,'location',false),
('delivery.bookings.edit','Edit pending booking','delivery','Bookings','action',true,'location',false),
('delivery.bookings.history','View delivery history','delivery','Bookings','view',true,'location',false),
('delivery.bookings.photo_view','View booking photo','delivery','Booking photos','view',true,'location',true),
('delivery.bookings.photo_upload','Upload or change booking photo','delivery','Booking photos','action',true,'location',true);
UPDATE identity_security_guard SET policy_version=policy_version+1 WHERE id=1;
`);}
export async function down(){throw new Error('Delivery rollback requires approved recovery.');}
