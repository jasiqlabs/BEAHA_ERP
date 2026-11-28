// BE-07 US-001: private staging metadata; bound photos are protected history.
export const config={transaction:true};
export async function up(knex){await knex.raw(String.raw`
CREATE TABLE inventory_photo (
 id uuid PRIMARY KEY,
 actor_id uuid NOT NULL REFERENCES identity_users(id) ON DELETE RESTRICT,
 location_id uuid NOT NULL REFERENCES locations_location(id) ON DELETE RESTRICT,
 unit_id uuid REFERENCES inventory_unit(id) ON DELETE RESTRICT,
 storage_ref uuid UNIQUE NOT NULL,
 sha256 bytea NOT NULL CHECK(octet_length(sha256)=32),
 content_type text NOT NULL CHECK(content_type IN ('image/jpeg','image/png')),
 byte_size integer NOT NULL CHECK(byte_size BETWEEN 1 AND 5242880),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 expires_at timestamptz NOT NULL CHECK(expires_at>created_at),
 stored_at timestamptz,
 bound_at timestamptz,
 current boolean NOT NULL DEFAULT false,
 delete_claimed_at timestamptz,
 deleted_at timestamptz,
 CHECK((unit_id IS NULL AND bound_at IS NULL AND NOT current) OR
       (unit_id IS NOT NULL AND bound_at IS NOT NULL AND stored_at IS NOT NULL AND delete_claimed_at IS NULL AND deleted_at IS NULL)),
 CHECK(bound_at IS NULL OR bound_at<expires_at),
 CHECK(deleted_at IS NULL OR delete_claimed_at IS NOT NULL)
);
CREATE UNIQUE INDEX inventory_photo_current_unit ON inventory_photo(unit_id) WHERE current;
CREATE INDEX inventory_photo_cleanup ON inventory_photo(expires_at,id) WHERE unit_id IS NULL AND deleted_at IS NULL;
CREATE FUNCTION inventory_protect_photo() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Inventory photo history must be retained' USING ERRCODE='23514'; END IF;
 IF NEW.id IS DISTINCT FROM OLD.id OR NEW.actor_id IS DISTINCT FROM OLD.actor_id OR NEW.location_id IS DISTINCT FROM OLD.location_id
 OR NEW.storage_ref IS DISTINCT FROM OLD.storage_ref OR NEW.sha256 IS DISTINCT FROM OLD.sha256 OR NEW.byte_size IS DISTINCT FROM OLD.byte_size
 OR NEW.content_type IS DISTINCT FROM OLD.content_type OR NEW.created_at IS DISTINCT FROM OLD.created_at OR NEW.expires_at IS DISTINCT FROM OLD.expires_at
 OR (OLD.stored_at IS NOT NULL AND NEW.stored_at IS DISTINCT FROM OLD.stored_at)
 OR (OLD.bound_at IS NOT NULL AND (NEW.bound_at IS DISTINCT FROM OLD.bound_at OR NEW.unit_id IS DISTINCT FROM OLD.unit_id OR (NOT OLD.current AND NEW.current)))
 OR (OLD.delete_claimed_at IS NOT NULL AND NEW.delete_claimed_at IS DISTINCT FROM OLD.delete_claimed_at)
 OR (OLD.deleted_at IS NOT NULL AND NEW.deleted_at IS DISTINCT FROM OLD.deleted_at) THEN
  RAISE EXCEPTION 'Inventory photo origin or history is protected' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END;
$$;
CREATE TRIGGER inventory_photo_protect BEFORE UPDATE OR DELETE ON inventory_photo FOR EACH ROW EXECUTE FUNCTION inventory_protect_photo();
`);}
export async function down(){throw new Error('Inventory photo rollback requires approved backup and recovery.');}
