// BE20 US001: manual account and draft journal owner; no posting action delivered.
export const config={transaction:true};
export async function up(knex){await knex.raw(String.raw`
CREATE TABLE journals_account(
 id uuid PRIMARY KEY,code varchar(40) NOT NULL CHECK(code=btrim(code) AND length(code)>0),
 code_key varchar(40) GENERATED ALWAYS AS (lower(btrim(code))) STORED UNIQUE,
 name varchar(120) NOT NULL CHECK(name=btrim(name) AND length(name)>0),
 name_key varchar(120) GENERATED ALWAYS AS (lower(btrim(name))) STORED UNIQUE,
 active boolean NOT NULL DEFAULT true,version bigint NOT NULL DEFAULT 1 CHECK(version>0),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),CHECK(updated_at>=created_at)
);
CREATE SEQUENCE journals_number_seq AS bigint MINVALUE 1;
CREATE TABLE journals_document(
 id uuid PRIMARY KEY,number bigint UNIQUE CHECK(number>0),
 branch_id uuid NOT NULL,branch_type text NOT NULL DEFAULT 'BRANCH' CHECK(branch_type='BRANCH'),
 FOREIGN KEY(branch_id,branch_type) REFERENCES locations_location(id,type) ON DELETE RESTRICT,
 reference_date date NOT NULL,narration varchar(1000) NOT NULL CHECK(length(btrim(narration))>0),
 state text NOT NULL DEFAULT 'DRAFT' CONSTRAINT journals_state_check CHECK(state='DRAFT'),
 version bigint NOT NULL DEFAULT 1 CHECK(version>0),created_by uuid NOT NULL REFERENCES identity_users(id) ON DELETE RESTRICT,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 posted_by uuid REFERENCES identity_users(id) ON DELETE RESTRICT,posted_at timestamptz,
 correction_of uuid REFERENCES journals_document(id) ON DELETE RESTRICT,
 CHECK(correction_of IS NULL OR correction_of<>id),CONSTRAINT journals_correction_gate CHECK(correction_of IS NULL),
 CHECK((state='DRAFT' AND number IS NULL AND posted_by IS NULL AND posted_at IS NULL) OR (state='POSTED' AND number IS NOT NULL AND posted_by IS NOT NULL AND posted_at IS NOT NULL)),
 CHECK(updated_at>=created_at),UNIQUE(id,branch_id)
);
CREATE INDEX journals_branch_date ON journals_document(branch_id,reference_date DESC,id);
CREATE INDEX journals_branch_state_date ON journals_document(branch_id,state,reference_date DESC,id);
CREATE INDEX journals_correction_ref ON journals_document(correction_of);
CREATE TABLE journals_line(
 id uuid PRIMARY KEY,journal_id uuid NOT NULL REFERENCES journals_document(id) ON DELETE RESTRICT,
 ordinal integer NOT NULL CHECK(ordinal BETWEEN 1 AND 100),account_id uuid NOT NULL REFERENCES journals_account(id) ON DELETE RESTRICT,
 debit_minor bigint NOT NULL CHECK(debit_minor>=0),credit_minor bigint NOT NULL CHECK(credit_minor>=0),
 tag varchar(120),account_code_snapshot varchar(40),account_name_snapshot varchar(120),
 CHECK((debit_minor>0 AND credit_minor=0) OR (credit_minor>0 AND debit_minor=0)),
 UNIQUE(journal_id,ordinal)
);
CREATE INDEX journals_line_account ON journals_line(account_id);
CREATE TABLE journals_audit(
 id uuid PRIMARY KEY,actor_id uuid NOT NULL REFERENCES identity_users(id) ON DELETE RESTRICT,
 branch_id uuid REFERENCES locations_location(id) ON DELETE RESTRICT,
 action text NOT NULL CONSTRAINT journals_audit_action CHECK(action IN ('journals.accounts.create','journals.accounts.edit','journals.accounts.change_status','journals.create','journals.edit')),
 target_kind text NOT NULL CHECK(target_kind IN ('ACCOUNT','JOURNAL')),target_ref uuid NOT NULL,version bigint NOT NULL CHECK(version>0),
 occurred_at timestamptz NOT NULL DEFAULT clock_timestamp(),request_key uuid NOT NULL,redacted_changes jsonb NOT NULL CHECK(jsonb_typeof(redacted_changes)='object'),
 CHECK((target_kind='ACCOUNT' AND branch_id IS NULL AND action LIKE 'journals.accounts.%') OR (target_kind='JOURNAL' AND branch_id IS NOT NULL AND action IN ('journals.create','journals.edit'))),
 UNIQUE(target_kind,target_ref,version),UNIQUE(actor_id,action,request_key),UNIQUE(actor_id,action,request_key,target_kind,target_ref,version)
);
CREATE TABLE journals_operation(
 actor_id uuid NOT NULL REFERENCES identity_users(id) ON DELETE RESTRICT,action_key text NOT NULL,
 request_key uuid NOT NULL,branch_id uuid REFERENCES locations_location(id) ON DELETE RESTRICT,
 digest bytea NOT NULL CHECK(octet_length(digest)=32),result_kind text NOT NULL CHECK(result_kind IN ('ACCOUNT','JOURNAL')),
 result_ref uuid NOT NULL,result_version bigint NOT NULL CHECK(result_version>0),completed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 additional_edit boolean NOT NULL DEFAULT false,
 CHECK((result_kind='ACCOUNT' AND branch_id IS NULL AND action_key IN ('journals.accounts.create','journals.accounts.edit','journals.accounts.change_status')) OR (result_kind='JOURNAL' AND branch_id IS NOT NULL AND action_key IN ('journals.create','journals.edit'))),
 CHECK(NOT additional_edit OR action_key='journals.accounts.change_status'),
 PRIMARY KEY(actor_id,action_key,request_key),UNIQUE(result_kind,result_ref,result_version),
 FOREIGN KEY(actor_id,action_key,request_key,result_kind,result_ref,result_version) REFERENCES journals_audit(actor_id,action,request_key,target_kind,target_ref,version) ON DELETE RESTRICT
);
CREATE FUNCTION journals_immutable() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN RAISE EXCEPTION 'Journal records must be retained' USING ERRCODE='23514'; END $$;
CREATE FUNCTION journals_account_guard() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Retain account history' USING ERRCODE='23514'; END IF;
 IF TG_OP='INSERT' THEN IF NEW.version<>1 OR NOT NEW.active THEN RAISE EXCEPTION 'Create an active account' USING ERRCODE='23514'; END IF;
 ELSE
 IF NEW.id<>OLD.id OR NEW.created_at<>OLD.created_at OR NEW.version<>OLD.version+1 OR NEW.updated_at<OLD.updated_at
 THEN RAISE EXCEPTION 'Refresh the account' USING ERRCODE='23514'; END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER journals_account_protect BEFORE INSERT OR UPDATE OR DELETE ON journals_account FOR EACH ROW EXECUTE FUNCTION journals_account_guard();
CREATE FUNCTION journals_document_guard() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Retain the journal' USING ERRCODE='23514'; END IF;
 IF NOT EXISTS(SELECT FROM locations_location WHERE id=NEW.branch_id AND type='BRANCH' AND active)
 THEN RAISE EXCEPTION 'Choose an active branch' USING ERRCODE='23514'; END IF;
 IF TG_OP='INSERT' THEN IF NEW.state<>'DRAFT' OR NEW.version<>1 THEN RAISE EXCEPTION 'Create a draft journal' USING ERRCODE='23514'; END IF;
 ELSE
 IF OLD.state<>'DRAFT' OR NEW.state<>'DRAFT' OR NEW.version<>OLD.version+1 OR NEW.updated_at<OLD.updated_at OR
 ROW(NEW.id,NEW.branch_id,NEW.branch_type,NEW.created_by,NEW.created_at,NEW.correction_of) IS DISTINCT FROM ROW(OLD.id,OLD.branch_id,OLD.branch_type,OLD.created_by,OLD.created_at,OLD.correction_of)
 THEN RAISE EXCEPTION 'Refresh the draft journal' USING ERRCODE='23514'; END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER journals_document_protect BEFORE INSERT OR UPDATE OR DELETE ON journals_document FOR EACH ROW EXECUTE FUNCTION journals_document_guard();
CREATE FUNCTION journals_line_guard() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
DECLARE parent_id uuid; parent_state text;
BEGIN
 IF TG_OP='DELETE' THEN parent_id:=OLD.journal_id; ELSE parent_id:=NEW.journal_id; END IF;
 IF TG_OP='UPDATE' AND NEW.journal_id<>OLD.journal_id THEN RAISE EXCEPTION 'Retain the journal line owner' USING ERRCODE='23514'; END IF;
 SELECT state INTO parent_state FROM journals_document WHERE id=parent_id FOR UPDATE;
 IF parent_state IS DISTINCT FROM 'DRAFT' THEN RAISE EXCEPTION 'Only draft lines can change' USING ERRCODE='23514'; END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF;
 IF NEW.account_code_snapshot IS NOT NULL OR NEW.account_name_snapshot IS NOT NULL THEN RAISE EXCEPTION 'Draft lines cannot have posted snapshots' USING ERRCODE='23514'; END IF;
 IF NOT EXISTS(SELECT FROM journals_account WHERE id=NEW.account_id AND active FOR SHARE) THEN RAISE EXCEPTION 'Choose an active account' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER journals_line_protect BEFORE INSERT OR UPDATE OR DELETE ON journals_line FOR EACH ROW EXECUTE FUNCTION journals_line_guard();
CREATE FUNCTION journals_audit_guard() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
 IF NEW.target_kind='ACCOUNT' THEN
  IF NOT EXISTS(SELECT FROM journals_account a WHERE a.id=NEW.target_ref AND a.version=NEW.version AND ((NEW.version=1 AND NEW.action='journals.accounts.create') OR (NEW.version>1 AND NEW.action IN ('journals.accounts.edit','journals.accounts.change_status')))) THEN RAISE EXCEPTION 'Account history must match current version' USING ERRCODE='23514'; END IF;
 ELSE
  IF NOT EXISTS(SELECT FROM journals_document j WHERE j.id=NEW.target_ref AND j.version=NEW.version AND j.branch_id=NEW.branch_id AND ((NEW.version=1 AND NEW.action='journals.create' AND j.created_by=NEW.actor_id) OR (NEW.version>1 AND NEW.action='journals.edit'))) THEN RAISE EXCEPTION 'Journal history must match current version' USING ERRCODE='23514'; END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER journals_audit_insert_check BEFORE INSERT ON journals_audit FOR EACH ROW EXECUTE FUNCTION journals_audit_guard();
CREATE TRIGGER journals_audit_immutable BEFORE UPDATE OR DELETE ON journals_audit FOR EACH ROW EXECUTE FUNCTION journals_immutable();
CREATE TRIGGER journals_operation_immutable BEFORE UPDATE OR DELETE ON journals_operation FOR EACH ROW EXECUTE FUNCTION journals_immutable();
CREATE FUNCTION journals_reconcile() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
DECLARE k text; context_id uuid; required_action text;
BEGIN
 IF TG_TABLE_NAME='journals_account' THEN
  k:='ACCOUNT';context_id:=NULL;
  IF TG_OP='INSERT' THEN required_action:='journals.accounts.create';
  ELSIF NEW.active IS DISTINCT FROM OLD.active THEN required_action:='journals.accounts.change_status';
  ELSE required_action:=NULL; END IF;
 ELSE
  k:='JOURNAL';context_id:=NEW.branch_id;required_action:=CASE WHEN TG_OP='INSERT' THEN 'journals.create' ELSE 'journals.edit' END;
 END IF;
 IF NOT EXISTS(SELECT FROM journals_operation o JOIN journals_audit a ON a.actor_id=o.actor_id AND a.action=o.action_key AND a.request_key=o.request_key AND a.target_kind=o.result_kind AND a.target_ref=o.result_ref AND a.version=o.result_version
 WHERE o.result_kind=k AND o.result_ref=NEW.id AND o.result_version=NEW.version AND o.branch_id IS NOT DISTINCT FROM context_id AND a.branch_id IS NOT DISTINCT FROM context_id AND (required_action IS NULL OR o.action_key=required_action))
 THEN RAISE EXCEPTION 'Journal operation and audit must reconcile' USING ERRCODE='23514'; END IF;
 RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER journals_account_reconciled AFTER INSERT OR UPDATE ON journals_account DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION journals_reconcile();
CREATE CONSTRAINT TRIGGER journals_document_reconciled AFTER INSERT OR UPDATE ON journals_document DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION journals_reconcile();
CREATE FUNCTION journals_totals_guard() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
DECLARE parent_id uuid; n bigint; d numeric; c numeric; first_ordinal integer; last_ordinal integer;
BEGIN
 IF TG_TABLE_NAME='journals_document' THEN parent_id:=NEW.id;
 ELSIF TG_OP='DELETE' THEN parent_id:=OLD.journal_id; ELSE parent_id:=NEW.journal_id; END IF;
 SELECT count(*),coalesce(sum(debit_minor),0),coalesce(sum(credit_minor),0),min(ordinal),max(ordinal) INTO n,d,c,first_ordinal,last_ordinal FROM journals_line WHERE journal_id=parent_id;
 IF n<1 OR n>100 OR first_ordinal<>1 OR last_ordinal<>n OR d>9223372036854775807 OR c>9223372036854775807
 THEN RAISE EXCEPTION 'Review journal lines and totals' USING ERRCODE='23514'; END IF;
 RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER journals_document_totals AFTER INSERT OR UPDATE ON journals_document DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION journals_totals_guard();
CREATE CONSTRAINT TRIGGER journals_line_totals AFTER INSERT OR UPDATE OR DELETE ON journals_line DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION journals_totals_guard();
INSERT INTO identity_actions(action_key,label,module_key,feature_label,kind,delivered,scope_kind,sensitive) VALUES
 ('journals.accounts.view','View basic accounts','journals','Basic accounts','view',true,'organization',false),
 ('journals.accounts.create','Create basic account','journals','Basic accounts','create',true,'organization',true),
 ('journals.accounts.edit','Edit basic account','journals','Basic accounts','edit',true,'organization',true),
 ('journals.accounts.change_status','Change basic account status','journals','Basic accounts','action',true,'organization',true),
 ('journals.accounts.lookup','Choose journal account','journals','Manual journals','action',true,'location',false),
 ('journals.view','View manual journals','journals','Manual journals','view',true,'location',false),
 ('journals.create','Create draft journal','journals','Manual journals','create',true,'location',false),
 ('journals.edit','Edit draft journal','journals','Manual journals','edit',true,'location',false);
SELECT id FROM identity_security_guard WHERE id=1 FOR UPDATE;
WITH defaults(template_key,action_key) AS (VALUES ('accountant','journals.view'),('accountant','journals.create'),('accountant','journals.edit'),('accountant','journals.accounts.lookup'))
INSERT INTO identity_role_actions(role_id,action_key)
 SELECT r.id,d.action_key FROM defaults d JOIN identity_roles r ON r.template_key=d.template_key
 JOIN identity_actions a ON a.action_key=d.action_key AND a.delivered AND a.scope_kind='location' AND NOT a.sensitive
 WHERE r.active AND NOT r.protected AND r.version=1 AND r.assignment_revision=1 AND NOT EXISTS(SELECT 1 FROM identity_users u WHERE u.role_id=r.id)
 ON CONFLICT DO NOTHING;
UPDATE identity_security_guard SET policy_version=policy_version+1 WHERE id=1;
`);}
export async function down(){throw new Error('Journal recovery requires an approved forward fix or restore.');}
