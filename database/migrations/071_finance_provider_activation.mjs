// BE14 US001 activation candidate; migration itself enables no provider.
export const config={transaction:true};
export async function up(knex){await knex.raw(String.raw`
ALTER TABLE finance_provider_revision DROP CONSTRAINT finance_provider_revision_status_check;
ALTER TABLE finance_provider_revision ADD CONSTRAINT finance_provider_revision_status_check CHECK(status IN ('DRAFT','DISABLED','ARCHIVED','ENABLED'));
ALTER TABLE finance_provider_revision ADD COLUMN source_review_revision bigint;
ALTER TABLE finance_provider_revision ADD COLUMN finance_policy_revision varchar(64);
ALTER TABLE finance_provider_revision ADD CONSTRAINT finance_provider_activation_fields CHECK(
 (status='ENABLED' AND source_review_revision IS NOT NULL AND source_review_revision>0 AND source_review_revision::numeric+1=revision::numeric AND finance_policy_revision IS NOT NULL AND finance_policy_revision~'^[A-Za-z0-9_-]{1,64}$' AND created_by IS NOT NULL AND format_labels IS NOT NULL AND source_setup IS NOT NULL)
 OR (status<>'ENABLED' AND source_review_revision IS NULL AND finance_policy_revision IS NULL));
ALTER TABLE finance_provider_revision ADD CONSTRAINT finance_provider_activation_review_fk FOREIGN KEY(provider_id,source_review_revision) REFERENCES finance_provider_source_verification(provider_id,revision) ON DELETE RESTRICT;
ALTER TABLE finance_provider_operation DROP CONSTRAINT finance_provider_operation_event_check;
ALTER TABLE finance_provider_operation ADD CONSTRAINT finance_provider_operation_event_check CHECK(event IN ('CREATE','COPY','EDIT','DISABLE','ARCHIVE','ENABLE'));
CREATE FUNCTION finance_provider_activation_guard() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
DECLARE reviewed finance_provider_revision;
BEGIN
 IF NEW.status<>'ENABLED' THEN RETURN NEW; END IF;
 SELECT * INTO STRICT reviewed FROM finance_provider_revision WHERE provider_id=NEW.provider_id AND revision=NEW.source_review_revision;
 IF reviewed.status NOT IN ('DRAFT','DISABLED') OR reviewed.name IS DISTINCT FROM NEW.name OR reviewed.format_labels IS DISTINCT FROM NEW.format_labels OR reviewed.layout_rules IS DISTINCT FROM NEW.layout_rules OR reviewed.source_setup IS DISTINCT FROM NEW.source_setup THEN
  RAISE EXCEPTION 'Finance enablement requires unchanged reviewed configuration' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER finance_provider_activation_protect BEFORE INSERT ON finance_provider_revision FOR EACH ROW EXECUTE FUNCTION finance_provider_activation_guard();
CREATE OR REPLACE FUNCTION finance_provider_operation_guard() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
DECLARE r finance_provider_revision;
BEGIN
 IF TG_OP<>'INSERT' THEN RAISE EXCEPTION 'Finance provider operation is immutable' USING ERRCODE='23514'; END IF;
 SELECT * INTO STRICT r FROM finance_provider_revision WHERE provider_id=NEW.provider_id AND revision=NEW.result_revision;
 IF NOT ((NEW.event IN ('CREATE','COPY') AND r.revision=1 AND r.status='DRAFT') OR (NEW.event='EDIT' AND r.revision>1 AND r.status='DRAFT') OR (NEW.event='DISABLE' AND r.revision>1 AND r.status='DISABLED') OR (NEW.event='ARCHIVE' AND r.revision>1 AND r.status='ARCHIVED') OR (NEW.event='ENABLE' AND r.revision>1 AND r.status='ENABLED')) THEN
  RAISE EXCEPTION 'Finance provider operation does not match revision' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END $$;
`);}
export async function down(){throw new Error('Finance provider activation rollback requires approved recovery.');}
