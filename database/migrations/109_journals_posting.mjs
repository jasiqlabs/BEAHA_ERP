// BE20 US002: balanced posting, immutable snapshots and atomic operation.
export const config={transaction:true};
export async function up(knex){await knex.raw(String.raw`
ALTER TABLE journals_document DROP CONSTRAINT journals_state_check, ADD CONSTRAINT journals_state_check CHECK(state IN ('DRAFT','POSTED'));
ALTER TABLE journals_audit DROP CONSTRAINT journals_audit_action, ADD CONSTRAINT journals_audit_action CHECK(action IN ('journals.accounts.create','journals.accounts.edit','journals.accounts.change_status','journals.create','journals.edit','journals.post'));
-- Resolve the exact unnamed context checks created by 108, not unrelated constraints.
DO $$
DECLARE a text; o text;
BEGIN
 SELECT conname INTO STRICT a FROM pg_constraint WHERE conrelid='journals_audit'::regclass AND contype='c' AND pg_get_constraintdef(oid) LIKE '%target_kind%' AND pg_get_constraintdef(oid) LIKE '%branch_id%' AND pg_get_constraintdef(oid) LIKE '%journals.create%';
 SELECT conname INTO STRICT o FROM pg_constraint WHERE conrelid='journals_operation'::regclass AND contype='c' AND pg_get_constraintdef(oid) LIKE '%result_kind%' AND pg_get_constraintdef(oid) LIKE '%branch_id%' AND pg_get_constraintdef(oid) LIKE '%journals.create%';
 EXECUTE format('ALTER TABLE journals_audit DROP CONSTRAINT %I',a);
 EXECUTE format('ALTER TABLE journals_operation DROP CONSTRAINT %I',o);
END $$;
ALTER TABLE journals_audit ADD CONSTRAINT journals_audit_context CHECK((target_kind='ACCOUNT' AND branch_id IS NULL AND action LIKE 'journals.accounts.%') OR (target_kind='JOURNAL' AND branch_id IS NOT NULL AND action IN ('journals.create','journals.edit','journals.post')));
ALTER TABLE journals_operation ADD CONSTRAINT journals_operation_context CHECK((result_kind='ACCOUNT' AND branch_id IS NULL AND action_key IN ('journals.accounts.create','journals.accounts.edit','journals.accounts.change_status')) OR (result_kind='JOURNAL' AND branch_id IS NOT NULL AND action_key IN ('journals.create','journals.edit','journals.post')));
CREATE OR REPLACE FUNCTION journals_document_guard() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Retain the journal' USING ERRCODE='23514'; END IF;
 IF NOT EXISTS(SELECT FROM locations_location WHERE id=NEW.branch_id AND type='BRANCH' AND active)
 THEN RAISE EXCEPTION 'Choose an active branch' USING ERRCODE='23514'; END IF;
 IF TG_OP='INSERT' THEN IF NEW.state<>'DRAFT' OR NEW.version<>1 THEN RAISE EXCEPTION 'Create a draft journal' USING ERRCODE='23514'; END IF;
 ELSE
 IF OLD.state<>'DRAFT' OR NEW.state NOT IN ('DRAFT','POSTED') OR NEW.version<>OLD.version+1 OR NEW.updated_at<OLD.updated_at OR
 ROW(NEW.id,NEW.branch_id,NEW.branch_type,NEW.created_by,NEW.created_at,NEW.correction_of) IS DISTINCT FROM ROW(OLD.id,OLD.branch_id,OLD.branch_type,OLD.created_by,OLD.created_at,OLD.correction_of)
 THEN RAISE EXCEPTION 'Refresh the draft journal' USING ERRCODE='23514'; END IF;
  IF NEW.state='POSTED' THEN
   IF ROW(NEW.reference_date,NEW.narration) IS DISTINCT FROM ROW(OLD.reference_date,OLD.narration) OR NEW.posted_at<NEW.created_at OR NEW.posted_at>NEW.updated_at
   THEN RAISE EXCEPTION 'Review the journal before posting' USING ERRCODE='23514'; END IF;
   -- Current account facts must equal the final snapshots at the irreversible transition.
   PERFORM a.id FROM journals_account a WHERE a.id IN (SELECT account_id FROM journals_line WHERE journal_id=NEW.id) ORDER BY a.id FOR SHARE;
   IF EXISTS(SELECT FROM journals_line l JOIN journals_account a ON a.id=l.account_id WHERE l.journal_id=NEW.id AND (NOT a.active OR l.account_code_snapshot IS DISTINCT FROM a.code OR l.account_name_snapshot IS DISTINCT FROM a.name))
   THEN RAISE EXCEPTION 'Choose active accounts and review the journal' USING ERRCODE='23514'; END IF;
  END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE OR REPLACE FUNCTION journals_line_guard() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
DECLARE parent_id uuid; parent_state text;
BEGIN
 IF TG_OP='DELETE' THEN parent_id:=OLD.journal_id; ELSE parent_id:=NEW.journal_id; END IF;
 IF TG_OP='UPDATE' AND NEW.journal_id<>OLD.journal_id THEN RAISE EXCEPTION 'Retain the journal line owner' USING ERRCODE='23514'; END IF;
 SELECT state INTO parent_state FROM journals_document WHERE id=parent_id FOR UPDATE;
 IF parent_state IS DISTINCT FROM 'DRAFT' THEN RAISE EXCEPTION 'Only draft lines can change' USING ERRCODE='23514'; END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF;
 IF TG_OP='UPDATE' THEN
  IF ROW(NEW.id,NEW.journal_id,NEW.ordinal,NEW.account_id,NEW.debit_minor,NEW.credit_minor,NEW.tag) IS DISTINCT FROM ROW(OLD.id,OLD.journal_id,OLD.ordinal,OLD.account_id,OLD.debit_minor,OLD.credit_minor,OLD.tag) OR NEW.account_code_snapshot IS NULL OR NEW.account_name_snapshot IS NULL
  THEN RAISE EXCEPTION 'Only posting snapshots may be updated' USING ERRCODE='23514'; END IF;
  IF NOT EXISTS(SELECT FROM journals_account a WHERE a.id=NEW.account_id AND a.active AND a.code=NEW.account_code_snapshot AND a.name=NEW.account_name_snapshot FOR SHARE)
  THEN RAISE EXCEPTION 'Choose an active account' USING ERRCODE='23514'; END IF;
 ELSIF NEW.account_code_snapshot IS NOT NULL OR NEW.account_name_snapshot IS NOT NULL THEN RAISE EXCEPTION 'Draft lines cannot have posted snapshots' USING ERRCODE='23514'; END IF;
 IF NOT EXISTS(SELECT FROM journals_account WHERE id=NEW.account_id AND active FOR SHARE) THEN RAISE EXCEPTION 'Choose an active account' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
CREATE OR REPLACE FUNCTION journals_audit_guard() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
 IF NEW.target_kind='ACCOUNT' THEN
  IF NOT EXISTS(SELECT FROM journals_account a WHERE a.id=NEW.target_ref AND a.version=NEW.version AND ((NEW.version=1 AND NEW.action='journals.accounts.create') OR (NEW.version>1 AND NEW.action IN ('journals.accounts.edit','journals.accounts.change_status')))) THEN RAISE EXCEPTION 'Account history must match current version' USING ERRCODE='23514'; END IF;
 ELSE
  IF NOT EXISTS(SELECT FROM journals_document j WHERE j.id=NEW.target_ref AND j.version=NEW.version AND j.branch_id=NEW.branch_id AND ((NEW.version=1 AND NEW.action='journals.create' AND j.created_by=NEW.actor_id) OR (NEW.version>1 AND j.state='DRAFT' AND NEW.action='journals.edit') OR (NEW.version>1 AND j.state='POSTED' AND j.posted_by=NEW.actor_id AND NEW.action='journals.post'))) THEN RAISE EXCEPTION 'Journal history must match current version' USING ERRCODE='23514'; END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE OR REPLACE FUNCTION journals_reconcile() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
DECLARE k text; context_id uuid; required_action text;
BEGIN
 IF TG_TABLE_NAME='journals_account' THEN
  k:='ACCOUNT';context_id:=NULL;
  IF TG_OP='INSERT' THEN required_action:='journals.accounts.create';
  ELSIF NEW.active IS DISTINCT FROM OLD.active THEN required_action:='journals.accounts.change_status';
  ELSE required_action:=NULL; END IF;
 ELSE
  k:='JOURNAL';context_id:=NEW.branch_id;required_action:=CASE WHEN TG_OP='INSERT' THEN 'journals.create' WHEN NEW.state='POSTED' THEN 'journals.post' ELSE 'journals.edit' END;
 END IF;
 IF NOT EXISTS(SELECT FROM journals_operation o JOIN journals_audit a ON a.actor_id=o.actor_id AND a.action=o.action_key AND a.request_key=o.request_key AND a.target_kind=o.result_kind AND a.target_ref=o.result_ref AND a.version=o.result_version
 WHERE o.result_kind=k AND o.result_ref=NEW.id AND o.result_version=NEW.version AND o.branch_id IS NOT DISTINCT FROM context_id AND a.branch_id IS NOT DISTINCT FROM context_id AND (required_action IS NULL OR o.action_key=required_action))
 THEN RAISE EXCEPTION 'Journal operation and audit must reconcile' USING ERRCODE='23514'; END IF;
 RETURN NULL;
END $$;
CREATE OR REPLACE FUNCTION journals_totals_guard() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
DECLARE parent_id uuid; n bigint; d numeric; c numeric; first_ordinal integer; last_ordinal integer; parent_state text; missing_snapshots bigint; draft_snapshots bigint;
BEGIN
 IF TG_TABLE_NAME='journals_document' THEN parent_id:=NEW.id;
 ELSIF TG_OP='DELETE' THEN parent_id:=OLD.journal_id; ELSE parent_id:=NEW.journal_id; END IF;
 SELECT state INTO parent_state FROM journals_document WHERE id=parent_id;
 SELECT count(*),coalesce(sum(debit_minor),0),coalesce(sum(credit_minor),0),min(ordinal),max(ordinal),count(*) FILTER (WHERE account_code_snapshot IS NULL OR account_name_snapshot IS NULL),count(*) FILTER (WHERE account_code_snapshot IS NOT NULL OR account_name_snapshot IS NOT NULL) INTO n,d,c,first_ordinal,last_ordinal,missing_snapshots,draft_snapshots FROM journals_line WHERE journal_id=parent_id;
 IF n<1 OR n>100 OR first_ordinal<>1 OR last_ordinal<>n OR d>9223372036854775807 OR c>9223372036854775807
 THEN RAISE EXCEPTION 'Review journal lines and totals' USING ERRCODE='23514'; END IF;
 IF parent_state='POSTED' AND (n<2 OR d<=0 OR d<>c OR missing_snapshots<>0) THEN RAISE EXCEPTION 'Debits and credits must balance before posting' USING ERRCODE='23514'; END IF;
 IF parent_state='DRAFT' AND draft_snapshots<>0 THEN RAISE EXCEPTION 'Draft journal cannot retain posting snapshots' USING ERRCODE='23514'; END IF;
 RETURN NULL;
END $$;
INSERT INTO identity_actions(action_key,label,module_key,feature_label,kind,delivered,scope_kind,sensitive) VALUES ('journals.post','Post balanced manual journal','journals','Manual journals','action',true,'location',false);
SELECT id FROM identity_security_guard WHERE id=1 FOR UPDATE;
INSERT INTO identity_role_actions(role_id,action_key)
 SELECT r.id,'journals.post' FROM identity_roles r
 WHERE r.template_key='accountant' AND r.active AND NOT r.protected AND r.version=1 AND r.assignment_revision=1 AND NOT EXISTS(SELECT 1 FROM identity_users u WHERE u.role_id=r.id)
 ON CONFLICT DO NOTHING;
UPDATE identity_security_guard SET policy_version=policy_version+1 WHERE id=1;
`);}
export async function down(){throw new Error('Journal recovery requires an approved forward fix or restore.');}
