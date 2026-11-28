// BE11 US001 — central exact wallet, immutable manual credit and operation/audit.
export const config={transaction:true};
export async function up(knex){await knex.raw(String.raw`
CREATE TABLE wallet_account (
 customer_id uuid PRIMARY KEY REFERENCES customers_customer(id) ON DELETE RESTRICT,
 balance_minor bigint NOT NULL CHECK(balance_minor>=0),version bigint NOT NULL CHECK(version>0),
 updated_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE wallet_entry (
 id uuid PRIMARY KEY,customer_id uuid NOT NULL REFERENCES wallet_account(customer_id) ON DELETE RESTRICT,
 location_id uuid NOT NULL REFERENCES locations_location(id) ON DELETE RESTRICT,actor_id uuid NOT NULL REFERENCES identity_users(id) ON DELETE RESTRICT,
 kind text NOT NULL,amount_minor bigint NOT NULL CHECK(amount_minor>0),balance_after_minor bigint NOT NULL CHECK(balance_after_minor>=0),
 account_version bigint NOT NULL CHECK(account_version>1),
 source_kind text NOT NULL,source_ref uuid NOT NULL,reference_display varchar(120),
 occurred_at timestamptz NOT NULL DEFAULT clock_timestamp(),payload_digest bytea NOT NULL CHECK(octet_length(payload_digest)=32),
 UNIQUE(source_kind,source_ref),UNIQUE(customer_id,account_version),
 CONSTRAINT wallet_entry_source_kind CHECK(source_kind='MANUAL_CREDIT' AND kind='CREDIT')
);
CREATE TABLE wallet_operation (
 actor_id uuid NOT NULL REFERENCES identity_users(id) ON DELETE RESTRICT,action_key text NOT NULL,
 request_key uuid NOT NULL,location_id uuid NOT NULL REFERENCES locations_location(id) ON DELETE RESTRICT,
 payload_digest bytea NOT NULL CHECK(octet_length(payload_digest)=32),
 entry_id uuid NOT NULL UNIQUE REFERENCES wallet_entry(id) ON DELETE RESTRICT,completed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(actor_id,action_key,request_key),CONSTRAINT wallet_operation_action CHECK(action_key='wallet.credit')
);
CREATE TABLE wallet_audit (
 id uuid PRIMARY KEY,actor_id uuid NOT NULL REFERENCES identity_users(id) ON DELETE RESTRICT,
 location_id uuid NOT NULL REFERENCES locations_location(id) ON DELETE RESTRICT,entry_id uuid NOT NULL UNIQUE REFERENCES wallet_entry(id) ON DELETE RESTRICT,
 event_key text NOT NULL,occurred_at timestamptz NOT NULL DEFAULT clock_timestamp(),request_key uuid NOT NULL,
 CONSTRAINT wallet_audit_action CHECK(event_key='wallet.credit')
);
CREATE INDEX wallet_entry_customer_time ON wallet_entry(customer_id,occurred_at DESC,id DESC);
CREATE INDEX wallet_entry_customer_location_time ON wallet_entry(customer_id,location_id,occurred_at DESC,id DESC);
CREATE INDEX wallet_entry_location_time ON wallet_entry(location_id,occurred_at DESC,id DESC);
CREATE FUNCTION wallet_immutable() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN RAISE EXCEPTION 'Wallet history is immutable' USING ERRCODE='23514'; END; $$;
CREATE TRIGGER wallet_entry_immutable BEFORE UPDATE OR DELETE ON wallet_entry FOR EACH ROW EXECUTE FUNCTION wallet_immutable();
CREATE TRIGGER wallet_operation_immutable BEFORE UPDATE OR DELETE ON wallet_operation FOR EACH ROW EXECUTE FUNCTION wallet_immutable();
CREATE TRIGGER wallet_audit_immutable BEFORE UPDATE OR DELETE ON wallet_audit FOR EACH ROW EXECUTE FUNCTION wallet_immutable();
CREATE FUNCTION wallet_account_guard() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Wallet account history must be retained' USING ERRCODE='23514'; END IF;
 IF TG_OP='INSERT' THEN IF NEW.balance_minor<>0 OR NEW.version<>1 THEN RAISE EXCEPTION 'Wallet must start at zero' USING ERRCODE='23514'; END IF; RETURN NEW; END IF;
 IF NEW.customer_id<>OLD.customer_id OR NEW.version<>OLD.version+1 OR NEW.updated_at<OLD.updated_at OR NEW.balance_minor=OLD.balance_minor
 THEN RAISE EXCEPTION 'Wallet account must advance by one ledger event' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER wallet_account_protect BEFORE INSERT OR UPDATE OR DELETE ON wallet_account FOR EACH ROW EXECUTE FUNCTION wallet_account_guard();
CREATE FUNCTION wallet_entry_guard() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
DECLARE a wallet_account; prev wallet_entry; prior_balance numeric:=0; prior_version bigint:=1;
BEGIN
 SELECT * INTO a FROM wallet_account WHERE customer_id=NEW.customer_id FOR UPDATE;
 SELECT * INTO prev FROM wallet_entry WHERE customer_id=NEW.customer_id ORDER BY account_version DESC LIMIT 1;
 IF prev.id IS NOT NULL THEN prior_balance:=prev.balance_after_minor;prior_version:=prev.account_version; END IF;
 IF a.customer_id IS NULL OR NEW.account_version<>a.version OR NEW.account_version<>prior_version+1 OR NEW.balance_after_minor<>a.balance_minor
 OR NEW.balance_after_minor::numeric<>prior_balance+(CASE WHEN NEW.kind='CREDIT' THEN NEW.amount_minor::numeric ELSE -NEW.amount_minor::numeric END)
 OR NOT EXISTS(SELECT FROM locations_location WHERE id=NEW.location_id AND type='BRANCH' AND active)
 THEN RAISE EXCEPTION 'Wallet ledger does not match account movement' USING ERRCODE='23514'; END IF;
 NEW.occurred_at:=clock_timestamp();RETURN NEW;
END; $$;
CREATE TRIGGER wallet_entry_protect BEFORE INSERT ON wallet_entry FOR EACH ROW EXECUTE FUNCTION wallet_entry_guard();
CREATE FUNCTION wallet_account_reconcile() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
DECLARE a wallet_account; e wallet_entry;
BEGIN
 SELECT * INTO a FROM wallet_account WHERE customer_id=NEW.customer_id;
 SELECT * INTO e FROM wallet_entry WHERE customer_id=NEW.customer_id ORDER BY account_version DESC LIMIT 1;
 IF e.id IS NULL OR e.account_version<>a.version OR e.balance_after_minor<>a.balance_minor THEN RAISE EXCEPTION 'Wallet account lacks matching ledger' USING ERRCODE='23514'; END IF;
 RETURN NULL;
END; $$;
CREATE CONSTRAINT TRIGGER wallet_account_reconcile AFTER INSERT OR UPDATE ON wallet_account DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION wallet_account_reconcile();
CREATE FUNCTION wallet_entry_evidence() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
DECLARE o wallet_operation; a wallet_audit;
BEGIN
 SELECT * INTO o FROM wallet_operation WHERE entry_id=NEW.id;
 SELECT * INTO a FROM wallet_audit WHERE entry_id=NEW.id;
 IF o.entry_id IS NULL OR a.entry_id IS NULL OR o.actor_id<>NEW.actor_id OR a.actor_id<>NEW.actor_id OR o.location_id<>NEW.location_id OR a.location_id<>NEW.location_id
 OR o.payload_digest<>NEW.payload_digest OR a.event_key<>o.action_key OR a.request_key<>o.request_key
 OR (NEW.source_kind='MANUAL_CREDIT' AND (o.action_key<>'wallet.credit' OR o.request_key<>NEW.source_ref))
 THEN RAISE EXCEPTION 'Wallet ledger lacks matching operation and audit' USING ERRCODE='23514'; END IF;
 RETURN NULL;
END; $$;
CREATE CONSTRAINT TRIGGER wallet_entry_evidence AFTER INSERT ON wallet_entry DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION wallet_entry_evidence();
INSERT INTO identity_actions(action_key,label,module_key,feature_label,kind,delivered,scope_kind,sensitive) VALUES
('wallet.credit','Add store credit','wallet','Store credit','action',true,'location',true),
('wallet.balance_view','View available store credit','wallet','Store credit','view',true,'location',false);
UPDATE identity_security_guard SET policy_version=policy_version+1 WHERE id=1;
`);}
export async function down(){throw new Error('Wallet rollback requires approved recovery.');}
