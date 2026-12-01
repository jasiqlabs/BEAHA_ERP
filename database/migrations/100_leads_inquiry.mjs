// BE18 US001 inquiry owner; later story actions are not delivered yet.
export const config={transaction:true};
export async function up(knex){await knex.raw(String.raw`
CREATE TABLE leads_inquiry (
 id uuid PRIMARY KEY,branch_id uuid NOT NULL REFERENCES locations_location(id) ON DELETE RESTRICT,
 customer_id uuid,customer_name varchar(120) NOT NULL CHECK(length(btrim(customer_name))>0),
 mobile_e164 varchar(13) NOT NULL CHECK(mobile_e164~'^\+91[6-9][0-9]{9}$'),
 alternate_mobile_e164 varchar(13) CHECK(alternate_mobile_e164~'^\+91[6-9][0-9]{9}$'),
 inquiry_date date NOT NULL CHECK(inquiry_date BETWEEN DATE '0001-01-01' AND DATE '9999-12-31'),
 interest_sku_id uuid REFERENCES products_sku(id) ON DELETE RESTRICT,interest_text varchar(240),
 interest_label_snapshot varchar(240) NOT NULL CHECK(length(btrim(interest_label_snapshot))>0),
 expected_timeline varchar(120) NOT NULL CHECK(length(btrim(expected_timeline))>0),notes varchar(2000),
 assigned_employee_id uuid REFERENCES employees_profile(id) ON DELETE RESTRICT,assigned_name_snapshot varchar(120),
 followup_at timestamptz,status text NOT NULL DEFAULT 'NEW' CHECK(status IN ('NEW','IN_PROGRESS','FOLLOW_UP_SCHEDULED','CONVERTED','LOST')),
 version bigint NOT NULL DEFAULT 1 CHECK(version>0),created_by uuid NOT NULL REFERENCES identity_users(id) ON DELETE RESTRICT,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 UNIQUE(id,branch_id),CHECK((interest_sku_id IS NOT NULL AND interest_text IS NULL) OR (interest_sku_id IS NULL AND interest_text IS NOT NULL AND length(btrim(interest_text))>0 AND interest_text=interest_label_snapshot)),
 CHECK((assigned_employee_id IS NULL AND assigned_name_snapshot IS NULL) OR (assigned_employee_id IS NOT NULL AND assigned_name_snapshot IS NOT NULL AND length(btrim(assigned_name_snapshot))>0)),
 CHECK(status<>'FOLLOW_UP_SCHEDULED' OR followup_at IS NOT NULL)
);
CREATE INDEX leads_branch_date ON leads_inquiry(branch_id,inquiry_date DESC,id);
CREATE INDEX leads_branch_status_date ON leads_inquiry(branch_id,status,inquiry_date DESC,id);
CREATE INDEX leads_branch_assignee_followup ON leads_inquiry(branch_id,assigned_employee_id,followup_at,id);
CREATE INDEX leads_mobile ON leads_inquiry(branch_id,mobile_e164);
CREATE INDEX leads_name_prefix ON leads_inquiry(branch_id,lower(customer_name) text_pattern_ops);
CREATE TABLE leads_history (
 id uuid PRIMARY KEY,lead_id uuid NOT NULL,branch_id uuid NOT NULL,actor_id uuid NOT NULL REFERENCES identity_users(id) ON DELETE RESTRICT,
 action text NOT NULL CHECK(action IN ('CREATE','EDIT','ASSIGN','FOLLOWUP','STATUS')),at timestamptz NOT NULL DEFAULT clock_timestamp(),
 version bigint NOT NULL CHECK(version>0),prior_state jsonb,new_state jsonb NOT NULL CHECK(jsonb_typeof(new_state)='object'),
 safe_changes jsonb NOT NULL CHECK(jsonb_typeof(safe_changes)='object'),request_key uuid NOT NULL,
 UNIQUE(lead_id,version),FOREIGN KEY(lead_id,branch_id) REFERENCES leads_inquiry(id,branch_id) ON DELETE RESTRICT
);
CREATE TABLE leads_operation (
 actor_id uuid NOT NULL REFERENCES identity_users(id) ON DELETE RESTRICT,action_key text NOT NULL CHECK(action_key IN ('leads.create','leads.edit','leads.assign','leads.followup','leads.status')),request_key uuid NOT NULL,
 branch_id uuid NOT NULL,payload_digest bytea NOT NULL CHECK(octet_length(payload_digest)=32),result_ref uuid NOT NULL,result_version bigint NOT NULL CHECK(result_version>0),completed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(actor_id,action_key,request_key),FOREIGN KEY(result_ref,branch_id) REFERENCES leads_inquiry(id,branch_id) ON DELETE RESTRICT,
 FOREIGN KEY(result_ref,result_version) REFERENCES leads_history(lead_id,version) ON DELETE RESTRICT
);
CREATE FUNCTION leads_inquiry_guard() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Inquiry history must be retained' USING ERRCODE='23514'; END IF;
 IF TG_OP='INSERT' THEN
  IF NOT EXISTS(SELECT FROM locations_location WHERE id=NEW.branch_id AND type='BRANCH' AND active) OR NEW.status<>'NEW' OR NEW.version<>1 OR NEW.assigned_employee_id IS NOT NULL OR NEW.followup_at IS NOT NULL THEN RAISE EXCEPTION 'Choose an active branch and new inquiry' USING ERRCODE='23514'; END IF;
 ELSIF NEW.id IS DISTINCT FROM OLD.id OR NEW.branch_id IS DISTINCT FROM OLD.branch_id OR NEW.created_by IS DISTINCT FROM OLD.created_by OR NEW.created_at IS DISTINCT FROM OLD.created_at OR NEW.version<>OLD.version+1 THEN RAISE EXCEPTION 'Inquiry origin and version are protected' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER leads_inquiry_protect BEFORE INSERT OR UPDATE OR DELETE ON leads_inquiry FOR EACH ROW EXECUTE FUNCTION leads_inquiry_guard();
CREATE FUNCTION leads_immutable() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$ BEGIN RAISE EXCEPTION 'Inquiry history must be retained' USING ERRCODE='23514'; END $$;
CREATE TRIGGER leads_history_immutable BEFORE UPDATE OR DELETE ON leads_history FOR EACH ROW EXECUTE FUNCTION leads_immutable();
CREATE TRIGGER leads_operation_immutable BEFORE UPDATE OR DELETE ON leads_operation FOR EACH ROW EXECUTE FUNCTION leads_immutable();
CREATE FUNCTION leads_reconcile() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
 IF NOT EXISTS(SELECT FROM leads_history h JOIN leads_operation o ON o.result_ref=h.lead_id AND o.result_version=h.version AND o.actor_id=h.actor_id AND o.request_key=h.request_key AND o.branch_id=h.branch_id AND o.action_key='leads.'||lower(h.action) WHERE h.lead_id=NEW.id AND h.version=NEW.version AND h.branch_id=NEW.branch_id) THEN RAISE EXCEPTION 'Inquiry operation and history must reconcile' USING ERRCODE='23514'; END IF;
 RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER leads_reconciled AFTER INSERT OR UPDATE ON leads_inquiry DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION leads_reconcile();
INSERT INTO identity_actions(action_key,label,module_key,feature_label,kind,delivered,scope_kind,sensitive) VALUES
('leads.view','View inquiries','leads','Leads','view',true,'location',false),
('leads.create','Create inquiries','leads','Leads','action',true,'location',false),
('leads.history','View inquiry history','leads','Leads','view',true,'location',false);
UPDATE identity_security_guard SET policy_version=policy_version+1 WHERE id=1;
`);}
export async function down(){throw new Error('Inquiry recovery requires approved forward fix or restore.');}
