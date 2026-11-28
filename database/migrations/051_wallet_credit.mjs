// BE11 US001: central wallet, immutable ledger and restricted manual credit.
export const config={transaction:true};
export async function up(knex){await knex.raw(String.raw`
CREATE TABLE wallet_account (
 customer_id uuid PRIMARY KEY REFERENCES customers_customer(id) ON DELETE RESTRICT,
 balance_minor bigint NOT NULL CHECK(balance_minor>=0),version bigint NOT NULL CHECK(version>0),
 updated_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE wallet_entry (
 id uuid PRIMARY KEY,customer_id uuid NOT NULL REFERENCES wallet_account(customer_id) ON DELETE RESTRICT,
 location_id uuid NOT NULL REFERENCES locations_location(id) ON DELETE RESTRICT,
 actor_id uuid NOT NULL REFERENCES identity_users(id) ON DELETE RESTRICT,
 kind text NOT NULL CHECK(kind IN ('CREDIT','DEBIT')),amount_minor bigint NOT NULL CHECK(amount_minor>0),
 balance_after_minor bigint NOT NULL CHECK(balance_after_minor>=0),
 source_kind text NOT NULL CHECK(source_kind='MANUAL_CREDIT'),source_ref uuid NOT NULL,
 reference_display varchar(120),occurred_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 payload_digest bytea NOT NULL CHECK(octet_length(payload_digest)=32),
 UNIQUE(source_kind,source_ref),CHECK(kind='CREDIT')
);
CREATE TABLE wallet_operation (
 actor_id uuid NOT NULL REFERENCES identity_users(id) ON DELETE RESTRICT,
 action_key text NOT NULL CHECK(action_key='wallet.credit'),request_key uuid NOT NULL,
 location_id uuid NOT NULL REFERENCES locations_location(id) ON DELETE RESTRICT,
 payload_digest bytea NOT NULL CHECK(octet_length(payload_digest)=32),
 entry_id uuid NOT NULL UNIQUE REFERENCES wallet_entry(id) ON DELETE RESTRICT,
 completed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(actor_id,action_key,request_key)
);
CREATE TABLE wallet_audit (
 id uuid PRIMARY KEY,actor_id uuid NOT NULL REFERENCES identity_users(id) ON DELETE RESTRICT,
 location_id uuid NOT NULL REFERENCES locations_location(id) ON DELETE RESTRICT,
 entry_id uuid NOT NULL UNIQUE REFERENCES wallet_entry(id) ON DELETE RESTRICT,
 event_key text NOT NULL CHECK(event_key='wallet.credit'),occurred_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 request_key uuid NOT NULL
);
CREATE INDEX wallet_customer_time ON wallet_entry(customer_id,occurred_at DESC,id DESC);
CREATE INDEX wallet_customer_location_time ON wallet_entry(customer_id,location_id,occurred_at DESC,id DESC);
CREATE INDEX wallet_location_time ON wallet_entry(location_id,occurred_at DESC,id DESC);
CREATE FUNCTION wallet_immutable() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN RAISE EXCEPTION 'Wallet ledger and operation history are immutable' USING ERRCODE='23514'; END; $$;
CREATE TRIGGER wallet_entry_immutable BEFORE UPDATE OR DELETE ON wallet_entry FOR EACH ROW EXECUTE FUNCTION wallet_immutable();
CREATE TRIGGER wallet_operation_immutable BEFORE UPDATE OR DELETE ON wallet_operation FOR EACH ROW EXECUTE FUNCTION wallet_immutable();
CREATE TRIGGER wallet_audit_immutable BEFORE UPDATE OR DELETE ON wallet_audit FOR EACH ROW EXECUTE FUNCTION wallet_immutable();
CREATE FUNCTION wallet_account_guard() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Wallet accounts must be retained' USING ERRCODE='23514'; END IF;
 IF TG_OP='INSERT' THEN
  IF NEW.balance_minor<>0 OR NEW.version<>1 THEN RAISE EXCEPTION 'Wallet must start at zero' USING ERRCODE='23514'; END IF;
 ELSE
  IF NEW.customer_id<>OLD.customer_id OR NEW.version<>OLD.version+1 OR NEW.balance_minor<=OLD.balance_minor OR NEW.updated_at<OLD.updated_at THEN RAISE EXCEPTION 'Invalid wallet credit transition' USING ERRCODE='23514'; END IF;
 END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER wallet_account_protect BEFORE INSERT OR UPDATE OR DELETE ON wallet_account FOR EACH ROW EXECUTE FUNCTION wallet_account_guard();
INSERT INTO identity_actions(action_key,label,module_key,feature_label,kind,delivered,scope_kind,sensitive) VALUES
('wallet.credit','Add store credit','wallet','Customer wallet','action',true,'location',true);
UPDATE identity_security_guard SET policy_version=policy_version+1 WHERE id=1;
`);}
export async function down(){throw new Error('Wallet rollback requires approved recovery.');}
