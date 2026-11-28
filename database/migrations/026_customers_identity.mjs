// BE-06 US-001: one central customer identity with durable original-context receipts and immutable audit.
export const config={transaction:true};
export async function up(knex){await knex.raw(String.raw`
CREATE TABLE customers_customer (
 id uuid PRIMARY KEY,
 name varchar(120) NOT NULL CHECK(name=btrim(name) AND name<>''),
 mobile_e164 varchar(13) NOT NULL CONSTRAINT customers_mobile_unique UNIQUE CHECK(mobile_e164 ~ '^[+]91[6-9][0-9]{9}$'),
 address varchar(500) CHECK(address IS NULL OR address<>''),
 version bigint NOT NULL DEFAULT 1 CHECK(version>0),
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 created_by uuid NOT NULL REFERENCES identity_users(id) ON DELETE RESTRICT,
 created_location_id uuid NOT NULL REFERENCES locations_location(id) ON DELETE RESTRICT
);
CREATE INDEX customers_name_order ON customers_customer(lower(name),id);
CREATE INDEX customers_name_prefix ON customers_customer(lower(name) text_pattern_ops,id);
CREATE TABLE customers_operation (
 actor_id uuid NOT NULL REFERENCES identity_users(id) ON DELETE RESTRICT,
 action_key text NOT NULL CHECK(action_key IN ('customers.create','customers.edit','customers.correct_mobile')),
 request_key uuid NOT NULL,
 payload_digest bytea NOT NULL CHECK(octet_length(payload_digest)=32),
 result_ref uuid NOT NULL REFERENCES customers_customer(id) ON DELETE RESTRICT,
 result_version bigint NOT NULL CHECK(result_version>0),
 location_id uuid NOT NULL REFERENCES locations_location(id) ON DELETE RESTRICT,
 completed_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(actor_id,action_key,request_key)
);
CREATE TABLE customers_audit (
 id uuid PRIMARY KEY,
 actor_id uuid NOT NULL REFERENCES identity_users(id) ON DELETE RESTRICT,
 customer_id uuid NOT NULL REFERENCES customers_customer(id) ON DELETE RESTRICT,
 context_location_id uuid NOT NULL REFERENCES locations_location(id) ON DELETE RESTRICT,
 event_key text NOT NULL CHECK(event_key IN ('customers.create','customers.edit','customers.correct_mobile')),
 changed_fields jsonb NOT NULL CHECK(jsonb_typeof(changed_fields)='object'),
 occurred_at timestamptz NOT NULL DEFAULT now(),
 request_key uuid NOT NULL
);
CREATE INDEX customers_audit_customer_time ON customers_audit(customer_id,occurred_at,id);
CREATE FUNCTION customers_protect_identity() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Customer identity history must be retained' USING ERRCODE='23514'; END IF;
 IF NEW.id IS DISTINCT FROM OLD.id OR NEW.created_by IS DISTINCT FROM OLD.created_by
 OR NEW.created_location_id IS DISTINCT FROM OLD.created_location_id OR NEW.created_at IS DISTINCT FROM OLD.created_at
 OR NEW.version<=OLD.version THEN
  RAISE EXCEPTION 'Customer origin and revision are protected' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END;
$$;
CREATE TRIGGER customers_identity_protect BEFORE UPDATE OR DELETE ON customers_customer FOR EACH ROW EXECUTE FUNCTION customers_protect_identity();
CREATE FUNCTION customers_immutable_history() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
 RAISE EXCEPTION 'Customer operation and audit history are immutable' USING ERRCODE='23514';
END;
$$;
CREATE TRIGGER customers_operation_protect BEFORE UPDATE OR DELETE ON customers_operation FOR EACH ROW EXECUTE FUNCTION customers_immutable_history();
CREATE TRIGGER customers_audit_protect BEFORE UPDATE OR DELETE ON customers_audit FOR EACH ROW EXECUTE FUNCTION customers_immutable_history();
`);}
export async function down(){throw new Error('Customer schema rollback requires approved backup and recovery.');}
