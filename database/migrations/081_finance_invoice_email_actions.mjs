// BE14 scoped history, retry and immutable attempt audit. No default role grants.
export const config={transaction:true};
export async function up(knex){await knex.raw(String.raw`
CREATE TABLE finance_invoice_email_attempt (
 sale_id uuid NOT NULL REFERENCES finance_invoice_email_intent(sale_id) ON DELETE RESTRICT,
 attempt integer NOT NULL CHECK(attempt BETWEEN 1 AND 3),
 phase text NOT NULL CHECK(phase IN ('CLAIM','RESULT')),
 state text NOT NULL,
 actor_id uuid NOT NULL REFERENCES identity_users(id) ON DELETE RESTRICT,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(sale_id,attempt,phase),
 CHECK((phase='CLAIM' AND state='IN_FLIGHT') OR (phase='RESULT' AND state IN ('ACKNOWLEDGED','FAILED_NOT_SENT','UNKNOWN')))
);
CREATE FUNCTION finance_invoice_email_attempt_guard() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
 IF TG_OP<>'INSERT' THEN RAISE EXCEPTION 'Invoice email attempt history is immutable' USING ERRCODE='23514'; END IF;
 IF NOT EXISTS(SELECT 1 FROM finance_invoice_email_intent i WHERE i.sale_id=NEW.sale_id AND i.attempts=NEW.attempt AND i.state=NEW.state) OR (NEW.phase='RESULT' AND NOT EXISTS(SELECT 1 FROM finance_invoice_email_attempt a WHERE a.sale_id=NEW.sale_id AND a.attempt=NEW.attempt AND a.phase='CLAIM')) THEN
  RAISE EXCEPTION 'Invoice email attempt must match the current operation' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER finance_invoice_email_attempt_protect BEFORE INSERT OR UPDATE OR DELETE ON finance_invoice_email_attempt FOR EACH ROW EXECUTE FUNCTION finance_invoice_email_attempt_guard();
CREATE FUNCTION finance_invoice_email_attempt_reconcile() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
 IF NEW.state IN ('IN_FLIGHT','ACKNOWLEDGED','FAILED_NOT_SENT','UNKNOWN') AND NOT EXISTS(SELECT 1 FROM public.finance_invoice_email_attempt a WHERE a.sale_id=NEW.sale_id AND a.attempt=NEW.attempts AND a.state=NEW.state AND a.phase=CASE WHEN NEW.state='IN_FLIGHT' THEN 'CLAIM' ELSE 'RESULT' END) THEN
  RAISE EXCEPTION 'Invoice email attempt audit is required' USING ERRCODE='23514';
 END IF;
 RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER finance_invoice_email_attempt_audited AFTER UPDATE ON finance_invoice_email_intent DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION finance_invoice_email_attempt_reconcile();
REVOKE ALL ON finance_invoice_email_attempt FROM PUBLIC;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='beaha_app') THEN EXECUTE 'REVOKE ALL ON finance_invoice_email_attempt FROM beaha_app'; END IF; END $$;
REVOKE ALL ON FUNCTION finance_invoice_email_attempt_guard(),finance_invoice_email_attempt_reconcile() FROM PUBLIC;
INSERT INTO identity_actions(action_key,label,module_key,feature_label,kind,delivered,scope_kind,sensitive) VALUES
 ('finance.history.view','View finance history','finance-do','Finance history','view',true,'location',true),
 ('finance.invoice.email.retry','Process or recover invoice email','finance-do','Finance history','action',true,'location',true);
UPDATE identity_security_guard SET policy_version=policy_version+1 WHERE id=1;
`);}
export async function down(){throw new Error('Finance email history recovery requires approved forward fix or restore.');}
