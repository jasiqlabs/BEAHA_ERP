// BE13 billing series registry; no default or seeded legal strategy.
export const config={transaction:true};
export async function up(knex){await knex.raw(String.raw`
CREATE TABLE sales_series (
 id uuid PRIMARY KEY,
 legal_scope_key varchar(160) NOT NULL CHECK(length(btrim(legal_scope_key))>0),
 financial_year_key varchar(16) NOT NULL CHECK(length(btrim(financial_year_key))>0),
 classification text NOT NULL CHECK(classification IN ('GST','LAWFUL_NON_GST')),
 series_key varchar(40) NOT NULL CHECK(series_key=btrim(series_key) AND length(series_key)>0),
 prefix varchar(40) NOT NULL CHECK(prefix=btrim(prefix) AND length(prefix)>0),
 next_number bigint NOT NULL CHECK(next_number>0),
 active boolean NOT NULL,
 version bigint NOT NULL CHECK(version>0),
 approved_document_policy_ref varchar(160) NOT NULL CHECK(length(btrim(approved_document_policy_ref))>0),
 UNIQUE(legal_scope_key,financial_year_key,series_key),
 UNIQUE(id,legal_scope_key,financial_year_key,classification)
);
CREATE TABLE sales_series_binding (
 location_id uuid NOT NULL,
 location_type text NOT NULL DEFAULT 'BRANCH' CHECK(location_type='BRANCH'),
 legal_scope_key varchar(160) NOT NULL,
 financial_year_key varchar(16) NOT NULL,
 classification text NOT NULL CHECK(classification IN ('GST','LAWFUL_NON_GST')),
 series_id uuid NOT NULL,
 version bigint NOT NULL CHECK(version>0),
 PRIMARY KEY(location_id,financial_year_key,classification),
 FOREIGN KEY(location_id,location_type) REFERENCES locations_location(id,type) ON DELETE RESTRICT,
 FOREIGN KEY(series_id,legal_scope_key,financial_year_key,classification) REFERENCES sales_series(id,legal_scope_key,financial_year_key,classification) ON DELETE RESTRICT
);
CREATE TABLE sales_billing_operation (
 actor_id uuid NOT NULL REFERENCES identity_users(id) ON DELETE RESTRICT,
 action_key text NOT NULL CHECK(action_key='sales.billing.manage'),
 request_key uuid NOT NULL,
 branch_id uuid NOT NULL,
 branch_type text NOT NULL DEFAULT 'BRANCH' CHECK(branch_type='BRANCH'),
 legal_scope_key varchar(160) NOT NULL,
 target_kind text NOT NULL CHECK(target_kind IN ('SERIES','BINDING')),
 series_id uuid NOT NULL REFERENCES sales_series(id) ON DELETE RESTRICT,
 result_version bigint NOT NULL CHECK(result_version>0),
 payload_digest bytea NOT NULL CHECK(octet_length(payload_digest)=32),
 completed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(actor_id,action_key,request_key),
 FOREIGN KEY(branch_id,branch_type) REFERENCES locations_location(id,type) ON DELETE RESTRICT
);
CREATE INDEX sales_billing_operation_series_version ON sales_billing_operation(series_id,result_version,target_kind);
CREATE TABLE sales_billing_audit (
 id uuid PRIMARY KEY,
 actor_id uuid NOT NULL,action_key text NOT NULL,request_key uuid NOT NULL,
 redacted_changes jsonb NOT NULL CHECK(jsonb_typeof(redacted_changes)='object'),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 UNIQUE(actor_id,action_key,request_key),
 FOREIGN KEY(actor_id,action_key,request_key) REFERENCES sales_billing_operation(actor_id,action_key,request_key) ON DELETE RESTRICT
);
CREATE FUNCTION sales_billing_immutable() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN RAISE EXCEPTION 'Billing operation and audit evidence are immutable' USING ERRCODE='23514'; END $$;
CREATE TRIGGER sales_billing_operation_immutable BEFORE UPDATE OR DELETE ON sales_billing_operation FOR EACH ROW EXECUTE FUNCTION sales_billing_immutable();
CREATE TRIGGER sales_billing_audit_immutable BEFORE UPDATE OR DELETE ON sales_billing_audit FOR EACH ROW EXECUTE FUNCTION sales_billing_immutable();
CREATE FUNCTION sales_series_guard() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Billing series cannot be deleted' USING ERRCODE='23514'; END IF;
 IF TG_OP='INSERT' THEN
  IF NEW.version<>1 THEN RAISE EXCEPTION 'Initial series revision must be one' USING ERRCODE='23514'; END IF;
  RETURN NEW;
 END IF;
 IF ROW(NEW.id,NEW.legal_scope_key,NEW.financial_year_key,NEW.classification,NEW.series_key,NEW.prefix,NEW.approved_document_policy_ref)
 IS DISTINCT FROM ROW(OLD.id,OLD.legal_scope_key,OLD.financial_year_key,OLD.classification,OLD.series_key,OLD.prefix,OLD.approved_document_policy_ref)
 THEN RAISE EXCEPTION 'Use a separately verified series for a changed numbering identity' USING ERRCODE='23514'; END IF;
 IF NEW.next_number IS DISTINCT FROM OLD.next_number THEN
  IF NOT OLD.active OR NOT NEW.active OR NEW.version<>OLD.version OR NEW.next_number::numeric<>OLD.next_number::numeric+1
  THEN RAISE EXCEPTION 'Billing counter cannot rewind, skip or change configuration' USING ERRCODE='23514'; END IF;
 ELSIF NEW.active=OLD.active OR NEW.version::numeric<>OLD.version::numeric+1 THEN
  RAISE EXCEPTION 'Billing status requires a new configuration revision' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER sales_series_protected BEFORE INSERT OR UPDATE OR DELETE ON sales_series FOR EACH ROW EXECUTE FUNCTION sales_series_guard();
CREATE FUNCTION sales_binding_guard() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Billing binding cannot be deleted' USING ERRCODE='23514'; END IF;
 IF TG_OP='UPDATE' THEN
  IF ROW(NEW.location_id,NEW.location_type,NEW.financial_year_key,NEW.classification) IS DISTINCT FROM ROW(OLD.location_id,OLD.location_type,OLD.financial_year_key,OLD.classification)
   OR NEW.version::numeric<>OLD.version::numeric+1 OR ROW(NEW.legal_scope_key,NEW.series_id) IS NOT DISTINCT FROM ROW(OLD.legal_scope_key,OLD.series_id)
  THEN RAISE EXCEPTION 'Billing binding change requires a new revision' USING ERRCODE='23514'; END IF;
 ELSIF NEW.version<>1 THEN RAISE EXCEPTION 'Initial binding revision must be one' USING ERRCODE='23514'; END IF;
 IF NOT EXISTS(SELECT FROM sales_series WHERE id=NEW.series_id AND active) THEN
  RAISE EXCEPTION 'Billing binding requires an active series' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER sales_binding_protected BEFORE INSERT OR UPDATE OR DELETE ON sales_series_binding FOR EACH ROW EXECUTE FUNCTION sales_binding_guard();
CREATE FUNCTION sales_series_evidence() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
 IF TG_OP='UPDATE' THEN IF NEW.version=OLD.version THEN RETURN NULL; END IF; END IF;
 IF NOT EXISTS(SELECT FROM sales_billing_operation o JOIN sales_billing_audit a USING(actor_id,action_key,request_key)
  WHERE o.target_kind='SERIES' AND o.series_id=NEW.id AND o.legal_scope_key=NEW.legal_scope_key AND o.result_version=NEW.version)
 THEN RAISE EXCEPTION 'Billing series configuration lacks operation evidence' USING ERRCODE='23514'; END IF;
 RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER sales_series_reconciled AFTER INSERT OR UPDATE ON sales_series DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION sales_series_evidence();
CREATE FUNCTION sales_binding_evidence() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
 IF NOT EXISTS(SELECT FROM sales_billing_operation o JOIN sales_billing_audit a USING(actor_id,action_key,request_key)
  WHERE o.target_kind='BINDING' AND o.branch_id=NEW.location_id AND o.series_id=NEW.series_id AND o.legal_scope_key=NEW.legal_scope_key AND o.result_version=NEW.version)
 THEN RAISE EXCEPTION 'Billing binding configuration lacks operation evidence' USING ERRCODE='23514'; END IF;
 RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER sales_binding_reconciled AFTER INSERT OR UPDATE ON sales_series_binding DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION sales_binding_evidence();
INSERT INTO identity_actions(action_key,label,module_key,feature_label,kind,delivered,scope_kind,sensitive) VALUES
('sales.billing.manage','Manage verified billing setup','sales','Billing setup','action',true,'location',true);
UPDATE identity_security_guard SET policy_version=policy_version+1 WHERE id=1;
`);}
export async function down(){throw new Error('Billing series rollback requires approved recovery.');}
