export const config={transaction:true};
export async function up(knex){await knex.raw(`
ALTER TABLE leads_operation ADD COLUMN customer_lookup_required boolean NOT NULL DEFAULT false;
-- Before 102, contact editing was unavailable. Backfill only the newly added
-- authorization metadata from unchanged original create snapshots, inside this
-- transactional migrator-only migration. Preserve all receipt business facts.
ALTER TABLE leads_operation DISABLE TRIGGER leads_operation_immutable;
UPDATE leads_operation o SET customer_lookup_required=true FROM leads_inquiry i
 WHERE i.id=o.result_ref AND i.customer_id IS NOT NULL AND o.action_key='leads.create';
ALTER TABLE leads_operation ENABLE TRIGGER leads_operation_immutable;
-- Reconcile the exact allowed change group against its immutable operation.
CREATE OR REPLACE FUNCTION leads_reconcile() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
DECLARE event text; allowed text[];
BEGIN
 SELECT h.action INTO event FROM leads_history h JOIN leads_operation o
 ON o.result_ref=h.lead_id AND o.result_version=h.version AND o.actor_id=h.actor_id
 AND o.request_key=h.request_key AND o.branch_id=h.branch_id AND o.action_key='leads.'||lower(h.action)
 WHERE h.lead_id=NEW.id AND h.version=NEW.version AND h.branch_id=NEW.branch_id;
 IF event IS NULL THEN RAISE EXCEPTION 'Inquiry operation and history must reconcile' USING ERRCODE='23514'; END IF;
 IF TG_OP='INSERT' THEN
  IF event<>'CREATE' THEN RAISE EXCEPTION 'Inquiry creation history required' USING ERRCODE='23514'; END IF;
  RETURN NULL;
 END IF;
 allowed:=CASE event
  WHEN 'EDIT' THEN ARRAY['customer_id','customer_name','mobile_e164','alternate_mobile_e164','inquiry_date','interest_sku_id','interest_text','interest_label_snapshot','expected_timeline','notes']
  WHEN 'ASSIGN' THEN ARRAY['assigned_employee_id','assigned_name_snapshot']
  WHEN 'FOLLOWUP' THEN ARRAY['status','followup_at']
  WHEN 'STATUS' THEN ARRAY['status']
  ELSE NULL END;
 IF allowed IS NULL OR (to_jsonb(OLD)-allowed-'version'-'updated_at') IS DISTINCT FROM (to_jsonb(NEW)-allowed-'version'-'updated_at')
 THEN RAISE EXCEPTION 'Inquiry action must change only its permitted fields' USING ERRCODE='23514'; END IF;
 RETURN NULL;
END $$;
CREATE INDEX leads_active_followup ON leads_inquiry(branch_id,followup_at,id) WHERE status='FOLLOW_UP_SCHEDULED';
INSERT INTO identity_actions(action_key,label,module_key,feature_label,kind,delivered,scope_kind,sensitive) VALUES
('leads.edit','Edit inquiry','leads','Leads','action',true,'location',false);
UPDATE identity_security_guard SET policy_version=policy_version+1 WHERE id=1;
`);}
export async function down(){throw new Error('Inquiry recovery requires approved forward fix or restore.');}
