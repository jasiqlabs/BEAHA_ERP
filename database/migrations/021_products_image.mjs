// BE-05 US-001: actor-bound private stages and retained SKU image history.
export const config={transaction:true};
export async function up(knex){await knex.raw(String.raw`
CREATE TABLE products_image (
 id uuid PRIMARY KEY,
 sku_id uuid REFERENCES products_sku(id) ON DELETE RESTRICT,
 actor_id uuid NOT NULL REFERENCES identity_users(id) ON DELETE RESTRICT,
 storage_ref uuid NOT NULL UNIQUE,
 sha256 bytea NOT NULL CHECK(octet_length(sha256)=32),
 content_type text NOT NULL CHECK(content_type IN ('image/jpeg','image/png')),
 byte_size integer NOT NULL CHECK(byte_size BETWEEN 1 AND 5242880),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 expires_at timestamptz NOT NULL,
 stored_at timestamptz,
 bound_at timestamptz,
 delete_claimed_at timestamptz,
 deleted_at timestamptz,
 ordinal integer CHECK(ordinal BETWEEN 1 AND 6),
 UNIQUE(sku_id,ordinal),
 CHECK(expires_at>created_at),
 CHECK(stored_at IS NULL OR (stored_at>=created_at AND stored_at<expires_at)),
 CHECK((sku_id IS NULL)=(bound_at IS NULL)),
 CHECK(bound_at IS NULL OR (stored_at IS NOT NULL AND bound_at>=stored_at AND bound_at<expires_at AND delete_claimed_at IS NULL)),
 CHECK(ordinal IS NULL OR bound_at IS NOT NULL),
 CHECK(delete_claimed_at IS NULL OR delete_claimed_at>=expires_at),
 CHECK(deleted_at IS NULL OR (delete_claimed_at IS NOT NULL AND deleted_at>=delete_claimed_at))
);
CREATE INDEX products_image_expiry_idx ON products_image(expires_at,id) WHERE bound_at IS NULL AND deleted_at IS NULL;
CREATE INDEX products_image_actor_idx ON products_image(actor_id,expires_at) WHERE bound_at IS NULL AND deleted_at IS NULL;
CREATE FUNCTION products_image_guard() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Product image history must be retained' USING ERRCODE='23514'; END IF;
 IF (NEW.id,NEW.actor_id,NEW.storage_ref,NEW.sha256,NEW.content_type,NEW.byte_size,NEW.created_at,NEW.expires_at)
 IS DISTINCT FROM (OLD.id,OLD.actor_id,OLD.storage_ref,OLD.sha256,OLD.content_type,OLD.byte_size,OLD.created_at,OLD.expires_at)
 OR (OLD.stored_at IS NOT NULL AND NEW.stored_at IS DISTINCT FROM OLD.stored_at)
 OR (OLD.bound_at IS NOT NULL AND (NEW.bound_at IS DISTINCT FROM OLD.bound_at OR NEW.sku_id IS DISTINCT FROM OLD.sku_id))
 OR (OLD.delete_claimed_at IS NOT NULL AND (NEW.delete_claimed_at IS DISTINCT FROM OLD.delete_claimed_at OR NEW.stored_at IS DISTINCT FROM OLD.stored_at))
 OR (OLD.deleted_at IS NOT NULL AND NEW.deleted_at IS DISTINCT FROM OLD.deleted_at)
 THEN RAISE EXCEPTION 'Product image state cannot be reinterpreted' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END;
$$;
CREATE TRIGGER products_image_state_guard BEFORE UPDATE OR DELETE ON products_image FOR EACH ROW EXECUTE FUNCTION products_image_guard();
ALTER TABLE products_operation DROP CONSTRAINT products_operation_action_key_check;
ALTER TABLE products_operation ADD CONSTRAINT products_operation_action_key_check CHECK(action_key IN ('products.master.create','products.master.edit','products.master.status','products.image.upload'));
ALTER TABLE products_audit DROP CONSTRAINT products_audit_action_key_check;
ALTER TABLE products_audit ADD CONSTRAINT products_audit_action_key_check CHECK(action_key IN ('products.master.create','products.master.edit','products.master.status','products.image.upload'));
`);}
export async function down(){throw new Error('Product image rollback requires approved backup and recovery.');}
