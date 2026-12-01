// BE16 US002 immutable aggregate candidate. No application posting grants/actions.
export const config={transaction:true};
export async function up(knex){await knex.raw(String.raw`
DO $$ BEGIN
 IF EXISTS(SELECT FROM sales_returns_document) THEN
  RAISE EXCEPTION 'Return history requires reviewed migration before assembly activation';
 END IF;
END $$;
ALTER TABLE sales_returns_document
 ADD COLUMN assembly_state text NOT NULL DEFAULT 'ASSEMBLING' CHECK(assembly_state IN ('ASSEMBLING','COMPLETED')),
 ADD COLUMN document_rounding_minor bigint NOT NULL DEFAULT 0;
ALTER TABLE sales_returns_line
 ADD COLUMN allocated_gross_minor bigint NOT NULL CHECK(allocated_gross_minor>=0),
 ADD COLUMN allocated_pre_tax_discount_minor bigint NOT NULL CHECK(allocated_pre_tax_discount_minor>=0),
 ADD CHECK(allocated_pre_tax_discount_minor::numeric+allocated_post_tax_discount_minor=allocated_discount_minor),
 ADD CHECK(allocated_taxable_minor::numeric+allocated_cgst_minor+allocated_sgst_minor+allocated_igst_minor-allocated_post_tax_discount_minor=allocated_total_minor);
CREATE TABLE sales_returns_settlement (
 id uuid PRIMARY KEY,return_id uuid NOT NULL REFERENCES sales_returns_document(id) ON DELETE RESTRICT,
 ordinal integer NOT NULL CHECK(ordinal BETWEEN 1 AND 20),
 kind text NOT NULL CHECK(kind IN ('RECORDED_REFUND','INTERNAL_STORE_CREDIT')),
 amount_minor bigint NOT NULL CHECK(amount_minor>0),
 recorded_mode_label varchar(120) CHECK(recorded_mode_label IS NULL OR length(btrim(recorded_mode_label))>0),
 reference_display varchar(160) CHECK(reference_display IS NULL OR length(btrim(reference_display))>0),
 wallet_entry_ref uuid UNIQUE REFERENCES wallet_entry(id) ON DELETE RESTRICT,
 UNIQUE(return_id,ordinal),
 CHECK((kind='INTERNAL_STORE_CREDIT' AND wallet_entry_ref IS NOT NULL AND recorded_mode_label IS NULL AND reference_display IS NULL)
 OR (kind='RECORDED_REFUND' AND wallet_entry_ref IS NULL))
);
CREATE UNIQUE INDEX sales_returns_one_credit ON sales_returns_settlement(return_id) WHERE kind='INTERNAL_STORE_CREDIT';
CREATE TABLE sales_returns_operation (
 actor_id uuid NOT NULL REFERENCES identity_users(id) ON DELETE RESTRICT,
 action_key text NOT NULL CHECK(action_key='sales_returns.complete'),
 request_key uuid NOT NULL,branch_id uuid NOT NULL,
 payload_digest bytea NOT NULL CHECK(octet_length(payload_digest)=32),
 return_id uuid NOT NULL UNIQUE,completed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(actor_id,action_key,request_key),
 UNIQUE(actor_id,action_key,request_key,return_id),
 FOREIGN KEY(return_id,branch_id) REFERENCES sales_returns_document(id,branch_id) ON DELETE RESTRICT
);
CREATE TABLE sales_returns_audit (
 id uuid PRIMARY KEY,actor_id uuid NOT NULL,action_key text NOT NULL CHECK(action_key='sales_returns.complete'),
 request_key uuid NOT NULL,branch_id uuid NOT NULL,return_id uuid NOT NULL UNIQUE,
 safe_changes jsonb NOT NULL CHECK(jsonb_typeof(safe_changes)='object' AND safe_changes<>'{}'::jsonb),
 occurred_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 FOREIGN KEY(return_id,branch_id) REFERENCES sales_returns_document(id,branch_id) ON DELETE RESTRICT,
 FOREIGN KEY(actor_id,action_key,request_key,return_id) REFERENCES sales_returns_operation(actor_id,action_key,request_key,return_id) ON DELETE RESTRICT
);
CREATE INDEX sales_returns_audit_branch_time ON sales_returns_audit(branch_id,occurred_at DESC,id);
CREATE FUNCTION sales_returns_document_guard() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Posted return records must be retained' USING ERRCODE='23514'; END IF;
 IF TG_OP='INSERT' THEN
  IF NEW.assembly_state<>'ASSEMBLING' THEN RAISE EXCEPTION 'Return must be assembled atomically' USING ERRCODE='23514'; END IF;
  RETURN NEW;
 END IF;
 IF OLD.assembly_state<>'ASSEMBLING' OR NEW.assembly_state<>'COMPLETED'
 OR to_jsonb(NEW)-'assembly_state' IS DISTINCT FROM to_jsonb(OLD)-'assembly_state'
 THEN RAISE EXCEPTION 'Return snapshot is immutable' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
DROP TRIGGER sales_returns_document_immutable ON sales_returns_document;
CREATE TRIGGER sales_returns_document_protect BEFORE INSERT OR UPDATE OR DELETE ON sales_returns_document FOR EACH ROW EXECUTE FUNCTION sales_returns_document_guard();
CREATE FUNCTION sales_returns_child_guard() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
DECLARE parent_state text;
BEGIN
 IF TG_OP<>'INSERT' THEN RAISE EXCEPTION 'Return history is immutable' USING ERRCODE='23514'; END IF;
 SELECT assembly_state INTO parent_state FROM sales_returns_document WHERE id=NEW.return_id FOR UPDATE;
 IF parent_state IS DISTINCT FROM 'ASSEMBLING' THEN RAISE EXCEPTION 'Return is not open for assembly' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
DROP TRIGGER sales_returns_line_immutable ON sales_returns_line;
CREATE TRIGGER sales_returns_line_protect BEFORE INSERT OR UPDATE OR DELETE ON sales_returns_line FOR EACH ROW EXECUTE FUNCTION sales_returns_child_guard();
CREATE TRIGGER sales_returns_settlement_protect BEFORE INSERT OR UPDATE OR DELETE ON sales_returns_settlement FOR EACH ROW EXECUTE FUNCTION sales_returns_child_guard();
CREATE TRIGGER sales_returns_operation_protect BEFORE INSERT OR UPDATE OR DELETE ON sales_returns_operation FOR EACH ROW EXECUTE FUNCTION sales_returns_child_guard();
CREATE TRIGGER sales_returns_audit_protect BEFORE INSERT OR UPDATE OR DELETE ON sales_returns_audit FOR EACH ROW EXECUTE FUNCTION sales_returns_child_guard();
CREATE FUNCTION sales_returns_reconcile() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
DECLARE h sales_returns_document%ROWTYPE; n bigint; line_total numeric; refund_total numeric; credit_total numeric;
BEGIN
 SELECT * INTO STRICT h FROM sales_returns_document WHERE id=NEW.id;
 IF h.assembly_state<>'COMPLETED' THEN RAISE EXCEPTION 'Incomplete return cannot commit' USING ERRCODE='23514'; END IF;
 SELECT count(*),coalesce(sum(allocated_total_minor::numeric),0) INTO n,line_total FROM sales_returns_line WHERE return_id=h.id;
 SELECT coalesce(sum(amount_minor::numeric) FILTER(WHERE kind='RECORDED_REFUND'),0),coalesce(sum(amount_minor::numeric) FILTER(WHERE kind='INTERNAL_STORE_CREDIT'),0)
 INTO refund_total,credit_total FROM sales_returns_settlement WHERE return_id=h.id;
 IF n<1 OR line_total+h.document_rounding_minor<>h.total_minor OR refund_total<>h.refund_minor OR credit_total<>h.credit_minor
 OR NOT EXISTS(SELECT FROM sales_returns_operation o JOIN sales_returns_audit a ON a.return_id=o.return_id
 WHERE o.return_id=h.id AND o.branch_id=h.branch_id AND o.actor_id=h.posted_by AND a.branch_id=h.branch_id AND a.actor_id=h.posted_by)
 THEN RAISE EXCEPTION 'Return totals or operation evidence do not reconcile' USING ERRCODE='23514'; END IF;
 RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER sales_returns_reconciled AFTER INSERT OR UPDATE ON sales_returns_document DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION sales_returns_reconcile();
REVOKE ALL ON sales_returns_settlement,sales_returns_operation,sales_returns_audit FROM PUBLIC,beaha_app;
`);}
export async function down(){throw new Error('Sales return recovery requires approved forward fix or restore.');}
