// BE14 US002 inactive storage candidate; no app grants, route or activation.
export const config={transaction:true};
export async function up(knex){await knex.raw(String.raw`
CREATE TABLE finance_do_use (
 sale_id uuid PRIMARY KEY REFERENCES sales_document(id) ON DELETE RESTRICT,
 evidence_id uuid NOT NULL UNIQUE REFERENCES finance_do_evidence(id) ON DELETE RESTRICT,
 provider_id uuid NOT NULL REFERENCES finance_provider(id) ON DELETE RESTRICT,
 do_number varchar(256) COLLATE "C" NOT NULL CHECK(length(do_number)>0 AND btrim(do_number)=do_number),
 expected_finance_minor bigint NOT NULL CHECK(expected_finance_minor>0),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 UNIQUE(provider_id,do_number)
);
CREATE FUNCTION finance_do_use_guard() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
DECLARE e finance_do_evidence; s sales_document; p finance_provider; r finance_provider_revision; pol finance_verified_policy; raw_net numeric; net_minor numeric;
BEGIN
 IF TG_OP<>'INSERT' THEN RAISE EXCEPTION 'Finance DO use is immutable' USING ERRCODE='23514'; END IF;
 SELECT * INTO STRICT e FROM finance_do_evidence WHERE id=NEW.evidence_id;
 SELECT * INTO STRICT p FROM finance_provider WHERE id=e.provider_id FOR SHARE;
 SELECT * INTO STRICT r FROM finance_provider_revision WHERE provider_id=e.provider_id AND revision=e.provider_revision;
 SELECT * INTO STRICT pol FROM finance_verified_policy WHERE provider_id=e.provider_id AND policy_revision=e.policy_revision AND active FOR SHARE;
 IF NEW.provider_id<>e.provider_id OR NEW.do_number<>e.do_number OR p.current_revision<>e.provider_revision OR r.status<>'ENABLED' OR r.finance_policy_revision IS DISTINCT FROM e.policy_revision OR e.expires_at<=clock_timestamp() THEN RAISE EXCEPTION 'Current finance evidence is required' USING ERRCODE='23514'; END IF;
 SELECT * INTO STRICT s FROM sales_document WHERE id=NEW.sale_id FOR UPDATE;
 IF s.assembly_state<>'ASSEMBLING' OR s.branch_id<>e.branch_id OR s.customer_id<>e.customer_id OR s.completed_by<>e.actor_id THEN RAISE EXCEPTION 'Finance use must match the sale being assembled' USING ERRCODE='23514'; END IF;
 raw_net:=(e.fields->>'netDisbursement')::numeric*100;
 IF raw_net<=0 OR raw_net>s.payable_minor THEN RAISE EXCEPTION 'Finance net amount is outside the bill' USING ERRCODE='23514'; END IF;
 IF pol.net_paise_rule='EXACT_PAISE' AND raw_net=trunc(raw_net) THEN net_minor:=raw_net;
 ELSIF pol.net_paise_rule='HALF_UP_PAISE' THEN net_minor:=round(raw_net);
 ELSE RAISE EXCEPTION 'Verified finance precision is required' USING ERRCODE='23514'; END IF;
 IF net_minor<>NEW.expected_finance_minor OR net_minor+s.paid_minor::numeric>s.payable_minor THEN RAISE EXCEPTION 'Finance allocation does not reconcile with recorded collection' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER finance_do_use_protect BEFORE INSERT OR UPDATE OR DELETE ON finance_do_use FOR EACH ROW EXECUTE FUNCTION finance_do_use_guard();
CREATE FUNCTION finance_do_use_reconcile() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM sales_document s WHERE s.id=NEW.sale_id AND s.assembly_state='COMPLETED' AND s.paid_minor::numeric+NEW.expected_finance_minor<=s.payable_minor) THEN RAISE EXCEPTION 'Finance use requires a completed reconciled sale' USING ERRCODE='23514'; END IF;
 RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER finance_do_use_reconciled AFTER INSERT ON finance_do_use DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION finance_do_use_reconcile();
REVOKE ALL ON TABLE finance_do_use FROM PUBLIC;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='beaha_app') THEN EXECUTE 'REVOKE ALL ON TABLE finance_do_use FROM beaha_app'; END IF; END $$;
`);}
export async function down(){throw new Error('Finance DO use rollback requires approved recovery.');}
