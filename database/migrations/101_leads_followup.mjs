export const config={transaction:true};
export async function up(knex){await knex.raw(`
CREATE UNIQUE INDEX leads_operation_one_version ON leads_operation(result_ref,result_version);
CREATE OR REPLACE FUNCTION leads_inquiry_guard() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Inquiry history must be retained' USING ERRCODE='23514'; END IF;
 IF TG_OP='INSERT' THEN
  IF NOT EXISTS(SELECT FROM locations_location WHERE id=NEW.branch_id AND type='BRANCH' AND active) OR NEW.status<>'NEW' OR NEW.version<>1 OR NEW.assigned_employee_id IS NOT NULL OR NEW.followup_at IS NOT NULL THEN RAISE EXCEPTION 'Choose an active branch and new inquiry' USING ERRCODE='23514'; END IF;
 ELSE
  IF NEW.id IS DISTINCT FROM OLD.id OR NEW.branch_id IS DISTINCT FROM OLD.branch_id OR NEW.created_by IS DISTINCT FROM OLD.created_by OR NEW.created_at IS DISTINCT FROM OLD.created_at OR NEW.version<>OLD.version+1 OR NOT EXISTS(SELECT FROM locations_location WHERE id=NEW.branch_id AND type='BRANCH' AND active) THEN RAISE EXCEPTION 'Inquiry origin and version are protected' USING ERRCODE='23514'; END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE FUNCTION leads_history_insert_guard() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
DECLARE r leads_inquiry%ROWTYPE; p jsonb;
BEGIN
 SELECT * INTO STRICT r FROM leads_inquiry WHERE id=NEW.lead_id AND branch_id=NEW.branch_id FOR UPDATE;
 IF r.version<>NEW.version OR NEW.new_state IS DISTINCT FROM jsonb_build_object('status',r.status,'assignedEmployeeId',r.assigned_employee_id,'assignedName',r.assigned_name_snapshot,'followupAt',NEW.new_state->'followupAt')
 OR NOT jsonb_exists(NEW.new_state,'followupAt') OR (NEW.new_state->>'followupAt')::timestamptz IS DISTINCT FROM r.followup_at THEN RAISE EXCEPTION 'Inquiry history must reflect current state' USING ERRCODE='23514'; END IF;
 IF NEW.version=1 THEN
  IF NEW.action<>'CREATE' OR NEW.prior_state IS NOT NULL THEN RAISE EXCEPTION 'Inquiry creation history required' USING ERRCODE='23514'; END IF;
 ELSE
  SELECT new_state INTO p FROM leads_history WHERE lead_id=NEW.lead_id AND version=NEW.version-1;
  IF p IS NULL OR NEW.prior_state IS DISTINCT FROM p OR NEW.action='CREATE' THEN RAISE EXCEPTION 'Inquiry history must preserve the previous state' USING ERRCODE='23514'; END IF;
  IF NEW.action='STATUS' AND (r.status='FOLLOW_UP_SCHEDULED' OR NEW.new_state-'status' IS DISTINCT FROM p-'status') OR NEW.action='ASSIGN' AND NEW.new_state-'assignedEmployeeId'-'assignedName' IS DISTINCT FROM p-'assignedEmployeeId'-'assignedName' OR NEW.action='FOLLOWUP' AND (r.status<>'FOLLOW_UP_SCHEDULED' OR NEW.new_state-'status'-'followupAt' IS DISTINCT FROM p-'status'-'followupAt') OR NEW.action='EDIT' AND NEW.new_state IS DISTINCT FROM p THEN RAISE EXCEPTION 'Inquiry action and history must agree' USING ERRCODE='23514'; END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER leads_history_insert_check BEFORE INSERT ON leads_history FOR EACH ROW EXECUTE FUNCTION leads_history_insert_guard();
INSERT INTO identity_actions(action_key,label,module_key,feature_label,kind,delivered,scope_kind,sensitive) VALUES
('leads.assign','Assign inquiries','leads','Leads','action',true,'location',false),
('leads.followup','Schedule follow-up','leads','Leads','action',true,'location',false),
('leads.status','Update inquiry status','leads','Leads','action',true,'location',false);
UPDATE identity_security_guard SET policy_version=policy_version+1 WHERE id=1;
`);}
export async function down(){throw new Error('Inquiry recovery requires approved forward fix or restore.');}
