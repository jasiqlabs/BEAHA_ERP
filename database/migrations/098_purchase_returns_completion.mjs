// BE17 US002: protected purchase-return aggregate and posting authority.
export const config={transaction:true};
export async function up(knex){await knex.raw(String.raw`
-- BE17 US002: protected exact-source/effect authority; no policy or evidence seeded.
DO $$ BEGIN
 IF EXISTS(SELECT FROM purchase_returns_document) THEN RAISE EXCEPTION 'Existing purchase return history requires reviewed migration before posting activation'; END IF;
END $$;
CREATE TABLE purchase_returns_verified_authority (
 original_purchase_id uuid NOT NULL,location_id uuid NOT NULL,supplier_id uuid NOT NULL,
 policy_revision varchar(64) NOT NULL CHECK(policy_revision~'^[0-9a-f]{64}$'),
 verification_ref varchar(64) NOT NULL UNIQUE CHECK(verification_ref~'^[0-9a-f]{64}$'),
 source_digest varchar(64) NOT NULL CHECK(source_digest~'^[0-9a-f]{64}$'),
 allocation_rule text NOT NULL CHECK(allocation_rule='CUMULATIVE_HALF_UP'),
 eligible_received_minor bigint NOT NULL CHECK(eligible_received_minor>=0),
 basis_by_line jsonb NOT NULL CHECK(jsonb_typeof(basis_by_line)='object' AND basis_by_line<>'{}'::jsonb),
 active boolean NOT NULL,created_at timestamptz NOT NULL DEFAULT clock_timestamp(),retired_at timestamptz,
 PRIMARY KEY(original_purchase_id,policy_revision),
 UNIQUE(original_purchase_id,location_id,policy_revision),
 FOREIGN KEY(original_purchase_id,location_id,supplier_id) REFERENCES purchases_document(id,location_id,supplier_id) ON DELETE RESTRICT,
 CHECK(active=(retired_at IS NULL))
);
CREATE UNIQUE INDEX purchase_returns_one_active_policy ON purchase_returns_verified_authority(original_purchase_id) WHERE active;
CREATE TABLE purchase_returns_posting_authority (
 verification_ref varchar(64) PRIMARY KEY CHECK(verification_ref~'^[0-9a-f]{64}$'),
 original_purchase_id uuid NOT NULL,location_id uuid NOT NULL,policy_revision varchar(64) NOT NULL,
 actor_id uuid NOT NULL REFERENCES identity_users(id) ON DELETE RESTRICT,
 effect_digest varchar(64) NOT NULL UNIQUE CHECK(effect_digest~'^[0-9a-f]{64}$'),
 template_revision varchar(160) NOT NULL CHECK(length(btrim(template_revision))>0),
 active boolean NOT NULL,created_at timestamptz NOT NULL DEFAULT clock_timestamp(),retired_at timestamptz,
 FOREIGN KEY(original_purchase_id,location_id,policy_revision) REFERENCES purchase_returns_verified_authority(original_purchase_id,location_id,policy_revision) ON DELETE RESTRICT,
 UNIQUE(verification_ref,original_purchase_id,location_id,policy_revision,actor_id),
 CHECK(active=(retired_at IS NULL))
);
-- Operator/migrator authority changes serialize with the original purchase
-- header lock used by completion. App role has SELECT only on evidence.
CREATE FUNCTION purchase_returns_authority_protect() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Supplier return authority history must be retained' USING ERRCODE='23514'; END IF;
 PERFORM 1 FROM purchases_document WHERE id=NEW.original_purchase_id AND location_id=NEW.location_id AND state='COMPLETED' FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Original completed purchase required' USING ERRCODE='23514'; END IF;
 IF TG_OP='INSERT' THEN
  IF NEW.active IS DISTINCT FROM true OR NEW.retired_at IS NOT NULL THEN RAISE EXCEPTION 'New authority must be active' USING ERRCODE='23514'; END IF;
  RETURN NEW;
 END IF;
 IF OLD.active IS DISTINCT FROM true OR NEW.active IS DISTINCT FROM false OR NEW.retired_at IS NULL OR
    to_jsonb(OLD)-'active'-'retired_at' IS DISTINCT FROM to_jsonb(NEW)-'active'-'retired_at'
 THEN RAISE EXCEPTION 'Authority may only be retired; retain original evidence' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER purchase_returns_verified_authority_guard BEFORE INSERT OR UPDATE OR DELETE ON purchase_returns_verified_authority FOR EACH ROW EXECUTE FUNCTION purchase_returns_authority_protect();
CREATE TRIGGER purchase_returns_posting_authority_guard BEFORE INSERT OR UPDATE OR DELETE ON purchase_returns_posting_authority FOR EACH ROW EXECUTE FUNCTION purchase_returns_authority_protect();
ALTER TABLE purchase_returns_document
 ADD COLUMN assembly_state text NOT NULL DEFAULT 'ASSEMBLING' CHECK(assembly_state IN ('ASSEMBLING','COMPLETED')),
 ADD COLUMN posting_verification_ref varchar(64) NOT NULL UNIQUE,
 ADD COLUMN posting_policy_revision varchar(64) NOT NULL,
 ADD COLUMN template_revision varchar(160) NOT NULL CHECK(length(btrim(template_revision))>0),
 ADD UNIQUE(id,location_id,posted_by),
 ADD FOREIGN KEY(posting_verification_ref,original_purchase_id,location_id,posting_policy_revision,posted_by)
 REFERENCES purchase_returns_posting_authority(verification_ref,original_purchase_id,location_id,policy_revision,actor_id) ON DELETE RESTRICT,
 ADD CHECK((approved_return_policy_snapshot->>'postingVerificationRef'=posting_verification_ref AND approved_return_policy_snapshot->>'policyRevision'=posting_policy_revision) IS TRUE);
CREATE TABLE purchase_returns_settlement (
 id uuid PRIMARY KEY,return_id uuid NOT NULL REFERENCES purchase_returns_document(id) ON DELETE RESTRICT,
 ordinal integer NOT NULL CHECK(ordinal BETWEEN 1 AND 20),
 kind text NOT NULL CHECK(kind IN ('SUPPLIER_REFUND','SUPPLIER_CREDIT')),
 amount_minor bigint NOT NULL CHECK(amount_minor>0),
 recorded_mode_label varchar(120) CHECK(recorded_mode_label IS NULL OR length(btrim(recorded_mode_label))>0),
 reference_display varchar(160) CHECK(reference_display IS NULL OR length(btrim(reference_display))>0),
 UNIQUE(return_id,ordinal)
);
CREATE TABLE purchase_returns_operation (
 actor_id uuid NOT NULL REFERENCES identity_users(id) ON DELETE RESTRICT,
 action_key text NOT NULL CHECK(action_key='purchase_returns.complete'),
 request_key uuid NOT NULL,location_id uuid NOT NULL,
 payload_digest bytea NOT NULL CHECK(octet_length(payload_digest)=32),
 return_id uuid NOT NULL UNIQUE,completed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(actor_id,action_key,request_key),
 UNIQUE(actor_id,action_key,request_key,return_id),
 FOREIGN KEY(return_id,location_id,actor_id) REFERENCES purchase_returns_document(id,location_id,posted_by) ON DELETE RESTRICT
);
CREATE TABLE purchase_returns_audit (
 id uuid PRIMARY KEY,actor_id uuid NOT NULL,action_key text NOT NULL CHECK(action_key='purchase_returns.complete'),
 request_key uuid NOT NULL,location_id uuid NOT NULL,return_id uuid NOT NULL UNIQUE,
 safe_changes jsonb NOT NULL CHECK(jsonb_typeof(safe_changes)='object' AND safe_changes<>'{}'::jsonb),
 occurred_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 FOREIGN KEY(return_id,location_id,actor_id) REFERENCES purchase_returns_document(id,location_id,posted_by) ON DELETE RESTRICT,
 FOREIGN KEY(actor_id,action_key,request_key,return_id) REFERENCES purchase_returns_operation(actor_id,action_key,request_key,return_id) ON DELETE RESTRICT
);
CREATE INDEX purchase_returns_audit_location_time ON purchase_returns_audit(location_id,occurred_at DESC,id);
CREATE FUNCTION purchase_returns_document_guard() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Posted purchase returns must be retained' USING ERRCODE='23514'; END IF;
 IF TG_OP='INSERT' THEN
  IF NEW.assembly_state<>'ASSEMBLING' THEN RAISE EXCEPTION 'Purchase return must be assembled atomically' USING ERRCODE='23514'; END IF;
  RETURN NEW;
 END IF;
 IF OLD.assembly_state<>'ASSEMBLING' OR NEW.assembly_state<>'COMPLETED' OR
    to_jsonb(NEW)-'assembly_state' IS DISTINCT FROM to_jsonb(OLD)-'assembly_state'
 THEN RAISE EXCEPTION 'Purchase return snapshot is immutable' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
DROP TRIGGER purchase_returns_document_immutable ON purchase_returns_document;
CREATE TRIGGER purchase_returns_document_immutable BEFORE INSERT OR UPDATE OR DELETE ON purchase_returns_document FOR EACH ROW EXECUTE FUNCTION purchase_returns_document_guard();
CREATE FUNCTION purchase_returns_child_guard() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
DECLARE parent_state text;
BEGIN
 IF TG_OP<>'INSERT' THEN RAISE EXCEPTION 'Purchase return history is immutable' USING ERRCODE='23514'; END IF;
 SELECT assembly_state INTO parent_state FROM purchase_returns_document WHERE id=NEW.return_id FOR UPDATE;
 IF parent_state IS DISTINCT FROM 'ASSEMBLING' THEN RAISE EXCEPTION 'Purchase return is not open for assembly' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
DROP TRIGGER purchase_returns_line_immutable ON purchase_returns_line;
CREATE TRIGGER purchase_returns_line_immutable BEFORE INSERT OR UPDATE OR DELETE ON purchase_returns_line FOR EACH ROW EXECUTE FUNCTION purchase_returns_child_guard();
CREATE TRIGGER purchase_returns_settlement_protect BEFORE INSERT OR UPDATE OR DELETE ON purchase_returns_settlement FOR EACH ROW EXECUTE FUNCTION purchase_returns_child_guard();
CREATE TRIGGER purchase_returns_operation_protect BEFORE INSERT OR UPDATE OR DELETE ON purchase_returns_operation FOR EACH ROW EXECUTE FUNCTION purchase_returns_child_guard();
CREATE TRIGGER purchase_returns_audit_protect BEFORE INSERT OR UPDATE OR DELETE ON purchase_returns_audit FOR EACH ROW EXECUTE FUNCTION purchase_returns_child_guard();
CREATE FUNCTION purchase_returns_component_guard() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
DECLARE part jsonb; amount numeric:=0;
BEGIN
 IF jsonb_typeof(NEW.allocated_tax_components)<>'array' OR jsonb_array_length(NEW.allocated_tax_components)>16 THEN
  RAISE EXCEPTION 'Original tax components must reconcile' USING ERRCODE='23514';
 END IF;
 FOR part IN SELECT value FROM jsonb_array_elements(NEW.allocated_tax_components) LOOP
  IF jsonb_typeof(part)<>'object' OR jsonb_typeof(part->'label') IS DISTINCT FROM 'string'
   OR length(btrim(part->>'label')) NOT BETWEEN 1 AND 80 OR jsonb_typeof(part->'amountMinor') IS DISTINCT FROM 'string'
   OR NOT coalesce((part->>'amountMinor')~'^(0|[1-9][0-9]{0,18})$',false)
  THEN RAISE EXCEPTION 'Invalid purchase return tax component' USING ERRCODE='23514'; END IF;
  amount:=amount+(part->>'amountMinor')::numeric;
 END LOOP;
 IF amount<>NEW.allocated_tax_minor THEN RAISE EXCEPTION 'Purchase return tax components do not reconcile' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER purchase_returns_line_tax_components BEFORE INSERT ON purchase_returns_line FOR EACH ROW EXECUTE FUNCTION purchase_returns_component_guard();
CREATE FUNCTION purchase_returns_reconcile() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
DECLARE h purchase_returns_document%ROWTYPE; n bigint; line_total numeric; refund_total numeric; credit_total numeric;
BEGIN
 SELECT * INTO STRICT h FROM purchase_returns_document WHERE id=NEW.id;
 IF h.assembly_state<>'COMPLETED' THEN RAISE EXCEPTION 'Incomplete purchase return cannot commit' USING ERRCODE='23514'; END IF;
 SELECT count(*),coalesce(sum(allocated_total_minor::numeric),0) INTO n,line_total FROM purchase_returns_line WHERE return_id=h.id;
 SELECT coalesce(sum(amount_minor::numeric) FILTER(WHERE kind='SUPPLIER_REFUND'),0),coalesce(sum(amount_minor::numeric) FILTER(WHERE kind='SUPPLIER_CREDIT'),0)
 INTO refund_total,credit_total FROM purchase_returns_settlement WHERE return_id=h.id;
 IF n<1 OR line_total<>h.total_minor OR refund_total<>h.refund_minor OR credit_total<>h.credit_minor
 OR NOT EXISTS(SELECT FROM purchase_returns_operation o JOIN purchase_returns_audit a ON a.return_id=o.return_id
 WHERE o.return_id=h.id AND o.location_id=h.location_id AND o.actor_id=h.posted_by AND a.location_id=h.location_id AND a.actor_id=h.posted_by)
 THEN RAISE EXCEPTION 'Purchase return totals or operation evidence do not reconcile' USING ERRCODE='23514'; END IF;
 IF NOT EXISTS(SELECT FROM purchase_returns_posting_authority p JOIN purchase_returns_verified_authority v
 ON v.original_purchase_id=p.original_purchase_id AND v.policy_revision=p.policy_revision
 WHERE p.verification_ref=h.posting_verification_ref AND p.active AND v.active AND p.template_revision=h.template_revision)
 THEN RAISE EXCEPTION 'Verified supplier return posting authority required' USING ERRCODE='23514'; END IF;
 RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER purchase_returns_reconciled AFTER INSERT OR UPDATE ON purchase_returns_document DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION purchase_returns_reconcile();
REVOKE ALL ON purchase_returns_verified_authority,purchase_returns_posting_authority,purchase_returns_settlement,purchase_returns_operation,purchase_returns_audit FROM PUBLIC,beaha_app;
INSERT INTO identity_actions(action_key,label,module_key,feature_label,kind,delivered,scope_kind,sensitive) VALUES
('purchase_returns.complete','Complete reviewed purchase returns','purchase_returns','Purchase returns','action',true,'location',true),
('purchase_returns.refund_record','Record authorized supplier refund','purchase_returns','Purchase returns','action',true,'location',true),
('purchase_returns.credit_record','Record authorized supplier credit','purchase_returns','Purchase returns','action',true,'location',true);
UPDATE identity_security_guard SET policy_version=policy_version+1 WHERE id=1;
`);}
export async function down(){throw new Error('Purchase return recovery requires approved forward fix or restore.');}
