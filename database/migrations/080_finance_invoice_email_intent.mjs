// BE14: durable optional invoice email intent, separate from financial posting.
export const config={transaction:true};
export async function up(knex){await knex.raw(String.raw`
CREATE TABLE finance_email_destination (
 provider_id uuid NOT NULL REFERENCES finance_provider(id) ON DELETE RESTRICT,
 revision varchar(64) NOT NULL CHECK(revision~'^[0-9a-f]{64}$'),
 recipient_digest varchar(64) NOT NULL CHECK(recipient_digest~'^[0-9a-f]{64}$'),
 transport_digest varchar(64) NOT NULL CHECK(transport_digest~'^[0-9a-f]{64}$'),
 verification_ref varchar(160) NOT NULL CHECK(length(btrim(verification_ref))>0),
 active boolean NOT NULL DEFAULT true,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(provider_id,revision)
);
CREATE TABLE finance_email_setting (
 provider_id uuid NOT NULL REFERENCES finance_provider(id) ON DELETE RESTRICT,
 revision bigint NOT NULL CHECK(revision>0),
 enabled boolean NOT NULL,
 destination_revision varchar(64),
 actor_id uuid NOT NULL REFERENCES identity_users(id) ON DELETE RESTRICT,
 request_key uuid NOT NULL,
 payload_digest bytea NOT NULL CHECK(octet_length(payload_digest)=32),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(provider_id,revision), UNIQUE(actor_id,request_key),
 FOREIGN KEY(provider_id,destination_revision) REFERENCES finance_email_destination(provider_id,revision) ON DELETE RESTRICT,
 CHECK(enabled=(destination_revision IS NOT NULL))
);
CREATE TABLE finance_invoice_email_intent (
 sale_id uuid PRIMARY KEY REFERENCES finance_do_use(sale_id) ON DELETE RESTRICT,
 provider_id uuid NOT NULL,
 setting_revision bigint NOT NULL,
 destination_revision varchar(64) NOT NULL,
 state text NOT NULL CHECK(state IN ('PENDING','IN_FLIGHT','ACKNOWLEDGED','FAILED_NOT_SENT','UNKNOWN','SUPPRESSED','REVIEW_REQUIRED')),
 attempts integer NOT NULL DEFAULT 0 CHECK(attempts BETWEEN 0 AND 3),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 FOREIGN KEY(provider_id,setting_revision) REFERENCES finance_email_setting(provider_id,revision) ON DELETE RESTRICT,
 FOREIGN KEY(provider_id,destination_revision) REFERENCES finance_email_destination(provider_id,revision) ON DELETE RESTRICT,
 CHECK((state<>'PENDING' OR attempts=0) AND (state NOT IN ('IN_FLIGHT','ACKNOWLEDGED','FAILED_NOT_SENT','UNKNOWN') OR attempts>0))
);
CREATE INDEX finance_invoice_email_unsent ON finance_invoice_email_intent(provider_id,setting_revision,sale_id) WHERE state IN ('PENDING','FAILED_NOT_SENT');
CREATE FUNCTION finance_email_destination_guard() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Verified email destination history is retained' USING ERRCODE='23514'; END IF;
 PERFORM 1 FROM public.finance_provider WHERE id=NEW.provider_id FOR UPDATE;
 IF TG_OP='INSERT' THEN
  IF NOT NEW.active THEN RAISE EXCEPTION 'New destination verification must be active' USING ERRCODE='23514'; END IF;
 ELSIF NOT OLD.active OR NEW.active OR (to_jsonb(NEW)-'active') IS DISTINCT FROM (to_jsonb(OLD)-'active') THEN
  RAISE EXCEPTION 'Only retirement of a verified email destination is allowed' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER finance_email_destination_protect BEFORE INSERT OR UPDATE OR DELETE ON finance_email_destination FOR EACH ROW EXECUTE FUNCTION finance_email_destination_guard();
CREATE FUNCTION finance_email_setting_guard() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE prior bigint; provider_status text;
BEGIN
 IF TG_OP<>'INSERT' THEN RAISE EXCEPTION 'Email setting history is immutable' USING ERRCODE='23514'; END IF;
 SELECT r.status INTO STRICT provider_status FROM public.finance_provider p JOIN public.finance_provider_revision r ON r.provider_id=p.id AND r.revision=p.current_revision WHERE p.id=NEW.provider_id FOR UPDATE OF p;
 SELECT coalesce(max(revision),0) INTO prior FROM public.finance_email_setting WHERE provider_id=NEW.provider_id;
 IF NEW.revision::numeric<>prior::numeric+1 OR provider_status='ARCHIVED' OR (NEW.enabled AND NOT EXISTS(SELECT 1 FROM public.finance_email_destination d WHERE d.provider_id=NEW.provider_id AND d.revision=NEW.destination_revision AND d.active)) THEN
  RAISE EXCEPTION 'Current verified email setting is required' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER finance_email_setting_protect BEFORE INSERT OR UPDATE OR DELETE ON finance_email_setting FOR EACH ROW EXECUTE FUNCTION finance_email_setting_guard();
CREATE FUNCTION finance_invoice_email_guard() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Invoice email history is retained' USING ERRCODE='23514'; END IF;
 IF (to_jsonb(NEW)-ARRAY['state','attempts','updated_at']) IS DISTINCT FROM (to_jsonb(OLD)-ARRAY['state','attempts','updated_at']) OR NOT (
  (OLD.state IN ('PENDING','FAILED_NOT_SENT') AND NEW.state='IN_FLIGHT' AND NEW.attempts=OLD.attempts+1) OR
  (OLD.state IN ('PENDING','FAILED_NOT_SENT') AND NEW.state IN ('SUPPRESSED','REVIEW_REQUIRED') AND NEW.attempts=OLD.attempts) OR
  (OLD.state='IN_FLIGHT' AND NEW.state IN ('ACKNOWLEDGED','FAILED_NOT_SENT','UNKNOWN') AND NEW.attempts=OLD.attempts)
 ) THEN RAISE EXCEPTION 'Invalid invoice email transition' USING ERRCODE='23514'; END IF;
 NEW.updated_at:=clock_timestamp();
 RETURN NEW;
END $$;
CREATE TRIGGER finance_invoice_email_protect BEFORE UPDATE OR DELETE ON finance_invoice_email_intent FOR EACH ROW EXECUTE FUNCTION finance_invoice_email_guard();
CREATE FUNCTION finance_invoice_email_create() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE setting public.finance_email_setting; destination_active boolean;
BEGIN
 -- finance_do_use_guard holds the provider lock through the sale transaction.
 SELECT * INTO setting FROM public.finance_email_setting WHERE provider_id=NEW.provider_id ORDER BY revision DESC LIMIT 1;
 IF NOT FOUND OR NOT setting.enabled THEN RETURN NULL; END IF;
 SELECT active INTO STRICT destination_active FROM public.finance_email_destination WHERE provider_id=setting.provider_id AND revision=setting.destination_revision;
 INSERT INTO public.finance_invoice_email_intent(sale_id,provider_id,setting_revision,destination_revision,state)
 VALUES(NEW.sale_id,NEW.provider_id,setting.revision,setting.destination_revision,CASE WHEN destination_active THEN 'PENDING' ELSE 'REVIEW_REQUIRED' END);
 RETURN NULL;
END $$;
CREATE TRIGGER finance_invoice_email_on_do_use AFTER INSERT ON finance_do_use FOR EACH ROW EXECUTE FUNCTION finance_invoice_email_create();
CREATE FUNCTION finance_invoice_email_setting_changed() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
 UPDATE public.finance_invoice_email_intent SET state=CASE WHEN NEW.enabled THEN 'REVIEW_REQUIRED' ELSE 'SUPPRESSED' END,updated_at=clock_timestamp()
 WHERE provider_id=NEW.provider_id AND state IN ('PENDING','FAILED_NOT_SENT');
 RETURN NULL;
END $$;
CREATE TRIGGER finance_invoice_email_setting_changed AFTER INSERT ON finance_email_setting FOR EACH ROW EXECUTE FUNCTION finance_invoice_email_setting_changed();
CREATE FUNCTION finance_invoice_email_destination_retired() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
 UPDATE public.finance_invoice_email_intent SET state='REVIEW_REQUIRED',updated_at=clock_timestamp()
 WHERE provider_id=NEW.provider_id AND destination_revision=NEW.revision AND state IN ('PENDING','FAILED_NOT_SENT');
 RETURN NULL;
END $$;
CREATE TRIGGER finance_invoice_email_destination_retired AFTER UPDATE ON finance_email_destination FOR EACH ROW EXECUTE FUNCTION finance_invoice_email_destination_retired();
CREATE FUNCTION finance_invoice_email_provider_changed() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
 IF NEW.status<>'ENABLED' THEN
  UPDATE public.finance_invoice_email_intent SET state=CASE WHEN NEW.status IN ('DISABLED','ARCHIVED') THEN 'SUPPRESSED' ELSE 'REVIEW_REQUIRED' END
  WHERE provider_id=NEW.provider_id AND state IN ('PENDING','FAILED_NOT_SENT');
 END IF;
 RETURN NULL;
END $$;
CREATE TRIGGER finance_invoice_email_provider_changed AFTER INSERT ON finance_provider_revision FOR EACH ROW EXECUTE FUNCTION finance_invoice_email_provider_changed();
REVOKE ALL ON finance_email_destination,finance_email_setting,finance_invoice_email_intent FROM PUBLIC;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='beaha_app') THEN EXECUTE 'REVOKE ALL ON finance_email_destination,finance_email_setting,finance_invoice_email_intent FROM beaha_app'; END IF; END $$;
REVOKE ALL ON FUNCTION finance_email_destination_guard(),finance_email_setting_guard(),finance_invoice_email_guard(),finance_invoice_email_create(),finance_invoice_email_setting_changed(),finance_invoice_email_destination_retired(),finance_invoice_email_provider_changed() FROM PUBLIC;
`);}
export async function down(){throw new Error('Finance invoice email recovery requires an approved forward fix or restore.');}
