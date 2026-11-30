// BE20 US003: linked correction, scoped history and immutable original.
export const config={transaction:true};
export async function up(knex){await knex.raw(String.raw`
ALTER TABLE journals_document DROP CONSTRAINT journals_correction_gate;
ALTER TABLE journals_document ADD CONSTRAINT journals_correction_branch_fk FOREIGN KEY(correction_of,branch_id) REFERENCES journals_document(id,branch_id) ON DELETE RESTRICT;
CREATE OR REPLACE FUNCTION journals_document_guard() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Retain the journal' USING ERRCODE='23514'; END IF;
 IF NOT EXISTS(SELECT FROM locations_location WHERE id=NEW.branch_id AND type='BRANCH' AND active)
 THEN RAISE EXCEPTION 'Choose an active branch' USING ERRCODE='23514'; END IF;
 IF NEW.correction_of IS NOT NULL AND NOT EXISTS(SELECT FROM journals_document s WHERE s.id=NEW.correction_of AND s.branch_id=NEW.branch_id AND s.state='POSTED' AND s.id<>NEW.id)
 THEN RAISE EXCEPTION 'Choose a posted journal from the same branch' USING ERRCODE='23514'; END IF;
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
 IF EXISTS(SELECT FROM journals_document j WHERE j.id=parent_id AND j.correction_of IS NOT NULL AND NOT EXISTS(SELECT FROM journals_document s WHERE s.id=j.correction_of AND s.branch_id=j.branch_id AND s.state='POSTED'))
 THEN RAISE EXCEPTION 'Choose a posted journal from the same branch' USING ERRCODE='23514'; END IF;
 RETURN NULL;
END $$;
INSERT INTO identity_actions(action_key,label,module_key,feature_label,kind,delivered,scope_kind,sensitive) VALUES
 ('journals.correct','Create and manage linked manual corrections','journals','Manual journals','action',true,'location',false),
 ('journals.history','View journal history','journals','Manual journals','view',true,'location',false);
SELECT id FROM identity_security_guard WHERE id=1 FOR UPDATE;
-- Explicit correction permission only, no automatic grant. Historical reads use an existing eligible unassigned template.
INSERT INTO identity_role_actions(role_id,action_key)
 SELECT r.id,'journals.history' FROM identity_roles r
 WHERE r.template_key='accountant' AND r.active AND NOT r.protected AND r.version=1 AND r.assignment_revision=1 AND NOT EXISTS(SELECT 1 FROM identity_users u WHERE u.role_id=r.id)
 ON CONFLICT DO NOTHING;
UPDATE identity_security_guard SET policy_version=policy_version+1 WHERE id=1;
`);}
export async function down(){throw new Error('Journal recovery requires an approved forward fix or restore.');}
