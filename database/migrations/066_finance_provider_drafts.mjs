// BE14 US001 isolated draft provider registry. No enabled finance state, action grant or mailbox setup.
export const config={transaction:true};
export async function up(knex){await knex.raw(String.raw`
CREATE TABLE finance_provider (
 id uuid PRIMARY KEY,
 code varchar(40) NOT NULL UNIQUE CHECK(code~'^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$'),
 current_revision bigint NOT NULL CHECK(current_revision>0)
);
CREATE TABLE finance_provider_revision (
 provider_id uuid NOT NULL REFERENCES finance_provider(id) ON DELETE RESTRICT,
 revision bigint NOT NULL CHECK(revision>0),
 name varchar(100) NOT NULL CHECK(name=btrim(name) AND length(name)>0),
 status text NOT NULL CHECK(status IN ('DRAFT','DISABLED','ARCHIVED')),
 format_labels jsonb CHECK(format_labels IS NULL OR (jsonb_typeof(format_labels)='object' AND format_labels \?& ARRAY['doNumber','netDisbursement'] AND octet_length(format_labels::text)<=8192)),
 created_by uuid REFERENCES identity_users(id) ON DELETE RESTRICT,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(provider_id,revision),UNIQUE(provider_id,revision,created_by),
 CHECK(created_by IS NOT NULL OR (revision=1 AND status='DRAFT' AND format_labels IS NULL))
);
ALTER TABLE finance_provider ADD CONSTRAINT finance_provider_current_fk FOREIGN KEY(id,current_revision) REFERENCES finance_provider_revision(provider_id,revision) DEFERRABLE INITIALLY DEFERRED;
CREATE TABLE finance_provider_operation (
 actor_id uuid NOT NULL REFERENCES identity_users(id) ON DELETE RESTRICT,
 action_key text NOT NULL CHECK(action_key='finance.providers.manage'),
 request_key uuid NOT NULL,
 provider_id uuid NOT NULL,
 result_revision bigint NOT NULL,
 payload_digest bytea NOT NULL CHECK(octet_length(payload_digest)=32),
 event text NOT NULL CHECK(event IN ('CREATE','COPY','EDIT','DISABLE','ARCHIVE')),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(actor_id,action_key,request_key),UNIQUE(provider_id,result_revision),
 FOREIGN KEY(provider_id,result_revision,actor_id) REFERENCES finance_provider_revision(provider_id,revision,created_by) ON DELETE RESTRICT
);
CREATE FUNCTION finance_provider_guard() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
DECLARE old_status text;
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Finance provider history is retained' USING ERRCODE='23514'; END IF;
 IF TG_OP='INSERT' THEN
  IF NEW.current_revision<>1 THEN RAISE EXCEPTION 'Finance provider must start at revision one' USING ERRCODE='23514'; END IF;
  RETURN NEW;
 END IF;
 SELECT status INTO STRICT old_status FROM finance_provider_revision WHERE provider_id=OLD.id AND revision=OLD.current_revision;
 IF NEW.id<>OLD.id OR NEW.code<>OLD.code OR NEW.current_revision::numeric<>OLD.current_revision::numeric+1 OR old_status='ARCHIVED' THEN
  RAISE EXCEPTION 'Invalid finance provider revision' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER finance_provider_protect BEFORE INSERT OR UPDATE OR DELETE ON finance_provider FOR EACH ROW EXECUTE FUNCTION finance_provider_guard();
CREATE FUNCTION finance_provider_revision_guard() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
DECLARE current_row finance_provider; label_count integer; distinct_count integer;
BEGIN
 IF TG_OP<>'INSERT' THEN RAISE EXCEPTION 'Finance provider revisions are immutable' USING ERRCODE='23514'; END IF;
 SELECT * INTO STRICT current_row FROM finance_provider WHERE id=NEW.provider_id FOR UPDATE;
 IF current_row.current_revision<>NEW.revision THEN RAISE EXCEPTION 'Only the next current revision may be added' USING ERRCODE='23514'; END IF;
 IF NEW.revision=1 AND NEW.status<>'DRAFT' THEN RAISE EXCEPTION 'A new provider starts as draft' USING ERRCODE='23514'; END IF;
 IF NEW.created_by IS NULL AND NOT (
  (NEW.provider_id='52c9664b-23dc-4b51-8e89-cb7ad3250001'::uuid AND current_row.code='bajaj' AND NEW.name='Bajaj Finance') OR
  (NEW.provider_id='52c9664b-23dc-4b51-8e89-cb7ad3250002'::uuid AND current_row.code='samsung' AND NEW.name='Samsung Finance+') OR
  (NEW.provider_id='52c9664b-23dc-4b51-8e89-cb7ad3250003'::uuid AND current_row.code='hdbfs' AND NEW.name='HDB Financial Services') OR
  (NEW.provider_id='52c9664b-23dc-4b51-8e89-cb7ad3250004'::uuid AND current_row.code='idfc' AND NEW.name='IDFC FIRST Bank')
 ) THEN RAISE EXCEPTION 'Provider configuration requires an accountable actor' USING ERRCODE='23514'; END IF;
 IF NEW.format_labels IS NOT NULL THEN
  IF EXISTS(SELECT FROM jsonb_each(NEW.format_labels) AS e(key,value) WHERE e.key NOT IN ('doNumber','netDisbursement','financedAmount','lenderDownPayment','collectedDownPayment','totalDownPayment','deductions','applicationReference','loanReference','validityText') OR jsonb_typeof(e.value)<>'string' OR length(e.value#>>'{}') NOT BETWEEN 1 AND 120 OR (e.value#>>'{}')<>btrim(e.value#>>'{}')) THEN
   RAISE EXCEPTION 'Invalid finance field mapping' USING ERRCODE='23514';
  END IF;
  SELECT count(*),count(DISTINCT lower(regexp_replace(value#>>'{}',' +',' ','g'))) INTO label_count,distinct_count FROM jsonb_each(NEW.format_labels);
  IF label_count<>distinct_count THEN RAISE EXCEPTION 'Finance field labels must be distinct' USING ERRCODE='23514'; END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER finance_provider_revision_protect BEFORE INSERT OR UPDATE OR DELETE ON finance_provider_revision FOR EACH ROW EXECUTE FUNCTION finance_provider_revision_guard();
CREATE FUNCTION finance_provider_operation_guard() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
DECLARE r finance_provider_revision;
BEGIN
 IF TG_OP<>'INSERT' THEN RAISE EXCEPTION 'Finance provider operation is immutable' USING ERRCODE='23514'; END IF;
 SELECT * INTO STRICT r FROM finance_provider_revision WHERE provider_id=NEW.provider_id AND revision=NEW.result_revision;
 IF NOT ((NEW.event IN ('CREATE','COPY') AND r.revision=1 AND r.status='DRAFT') OR (NEW.event='EDIT' AND r.revision>1 AND r.status='DRAFT') OR (NEW.event='DISABLE' AND r.revision>1 AND r.status='DISABLED') OR (NEW.event='ARCHIVE' AND r.revision>1 AND r.status='ARCHIVED')) THEN
  RAISE EXCEPTION 'Finance provider operation does not match revision' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER finance_provider_operation_protect BEFORE INSERT OR UPDATE OR DELETE ON finance_provider_operation FOR EACH ROW EXECUTE FUNCTION finance_provider_operation_guard();
CREATE FUNCTION finance_provider_revision_reconcile() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
 IF NEW.created_by IS NOT NULL AND NOT EXISTS(SELECT FROM finance_provider_operation WHERE provider_id=NEW.provider_id AND result_revision=NEW.revision AND actor_id=NEW.created_by) THEN
  RAISE EXCEPTION 'Finance provider operation audit is required' USING ERRCODE='23514';
 END IF;
 RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER finance_provider_revision_audited AFTER INSERT ON finance_provider_revision DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION finance_provider_revision_reconcile();
INSERT INTO finance_provider(id,code,current_revision) VALUES
('52c9664b-23dc-4b51-8e89-cb7ad3250001','bajaj',1),
('52c9664b-23dc-4b51-8e89-cb7ad3250002','samsung',1),
('52c9664b-23dc-4b51-8e89-cb7ad3250003','hdbfs',1),
('52c9664b-23dc-4b51-8e89-cb7ad3250004','idfc',1);
INSERT INTO finance_provider_revision(provider_id,revision,name,status) VALUES
('52c9664b-23dc-4b51-8e89-cb7ad3250001',1,'Bajaj Finance','DRAFT'),
('52c9664b-23dc-4b51-8e89-cb7ad3250002',1,'Samsung Finance+','DRAFT'),
('52c9664b-23dc-4b51-8e89-cb7ad3250003',1,'HDB Financial Services','DRAFT'),
('52c9664b-23dc-4b51-8e89-cb7ad3250004',1,'IDFC FIRST Bank','DRAFT');
SET CONSTRAINTS ALL IMMEDIATE;
`);}
export async function down(){throw new Error('Finance provider rollback requires approved recovery.');}
