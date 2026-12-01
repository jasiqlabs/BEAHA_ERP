// BE19 US002: versioned pending edits and one atomic immutable resolution.
export const config={transaction:true};
export async function up(knex){await knex.raw(String.raw`
ALTER TABLE complaints_record DROP CONSTRAINT complaints_state_check, ADD CONSTRAINT complaints_state_check CHECK(state IN ('PENDING','RESOLVED'));
ALTER TABLE complaints_history DROP CONSTRAINT complaints_history_action_check, ADD CONSTRAINT complaints_history_action_check CHECK(action IN ('CREATE','EDIT','RESOLVE'));
ALTER TABLE complaints_operation DROP CONSTRAINT complaints_operation_action_check, ADD CONSTRAINT complaints_operation_action_check CHECK(action_key IN ('complaints.create','complaints.edit','complaints.resolve'));
CREATE TABLE complaints_resolution (
 complaint_id uuid PRIMARY KEY,branch_id uuid NOT NULL,notes varchar(2000) NOT NULL CHECK(length(btrim(notes))>0),
 resolved_by uuid NOT NULL REFERENCES identity_users(id) ON DELETE RESTRICT,resolved_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 FOREIGN KEY(complaint_id,branch_id) REFERENCES complaints_record(id,branch_id) ON DELETE RESTRICT
);
CREATE OR REPLACE FUNCTION complaints_record_guard() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Complaint registration must be retained' USING ERRCODE='23514'; END IF;
 IF NOT EXISTS(SELECT FROM locations_location WHERE id=NEW.branch_id AND type='BRANCH' AND active)
 THEN RAISE EXCEPTION 'Choose an active branch' USING ERRCODE='23514'; END IF;
 IF TG_OP='INSERT' THEN
  IF NEW.state<>'PENDING' OR NEW.version<>1 THEN RAISE EXCEPTION 'Register a pending complaint' USING ERRCODE='23514'; END IF;
 ELSE
  IF OLD.state<>'PENDING' OR NEW.version<>OLD.version+1 OR NEW.updated_at<OLD.updated_at
   OR ROW(NEW.id,NEW.number,NEW.branch_id,NEW.branch_type,NEW.created_by,NEW.created_at) IS DISTINCT FROM ROW(OLD.id,OLD.number,OLD.branch_id,OLD.branch_type,OLD.created_by,OLD.created_at)
  THEN RAISE EXCEPTION 'Refresh the pending complaint' USING ERRCODE='23514'; END IF;
  IF NEW.state='RESOLVED' THEN
   IF ROW(NEW.customer_id,NEW.customer_name,NEW.mobile_e164,NEW.address,NEW.sku_id,NEW.product_name,NEW.brand_name,NEW.company_name,NEW.category_name,NEW.unit_id,NEW.serial_display,NEW.imei_display,NEW.source_sale_id,NEW.complaint_kind,NEW.description) IS DISTINCT FROM ROW(OLD.customer_id,OLD.customer_name,OLD.mobile_e164,OLD.address,OLD.sku_id,OLD.product_name,OLD.brand_name,OLD.company_name,OLD.category_name,OLD.unit_id,OLD.serial_display,OLD.imei_display,OLD.source_sale_id,OLD.complaint_kind,OLD.description)
   THEN RAISE EXCEPTION 'Resolution cannot change complaint details' USING ERRCODE='23514'; END IF;
   RETURN NEW;
  END IF;
 END IF;
 IF NEW.customer_id IS NOT NULL AND NOT EXISTS(SELECT FROM customers_customer c WHERE c.id=NEW.customer_id AND c.name=NEW.customer_name AND c.mobile_e164=NEW.mobile_e164)
 THEN RAISE EXCEPTION 'Review the linked complaint customer' USING ERRCODE='23514'; END IF;
 IF NEW.sku_id IS NOT NULL AND NOT EXISTS(SELECT FROM products_sku s JOIN products_family f ON f.id=s.family_id LEFT JOIN products_brand b ON b.id=f.brand_id LEFT JOIN products_category cat ON cat.id=f.category_id WHERE s.id=NEW.sku_id AND f.name=NEW.product_name AND b.name IS NOT DISTINCT FROM NEW.brand_name AND cat.name IS NOT DISTINCT FROM NEW.category_name)
 THEN RAISE EXCEPTION 'Review the linked complaint product' USING ERRCODE='23514'; END IF;
 IF NEW.unit_id IS NOT NULL AND NOT EXISTS(SELECT FROM inventory_unit u WHERE u.id=NEW.unit_id AND u.location_id=NEW.branch_id AND u.sku_id=NEW.sku_id AND u.serial_display=NEW.serial_display
 AND (NEW.imei_display IS NULL OR EXISTS(SELECT FROM inventory_imei i WHERE i.unit_id=u.id AND i.imei=NEW.imei_display))
 AND (u.state<>'SOLD' OR u.sold_sale_ref IS NOT DISTINCT FROM NEW.source_sale_id))
 THEN RAISE EXCEPTION 'Review the verified complaint device' USING ERRCODE='23514'; END IF;
 IF NEW.source_sale_id IS NOT NULL AND NOT EXISTS(SELECT FROM sales_document s WHERE s.id=NEW.source_sale_id AND s.branch_id=NEW.branch_id AND s.assembly_state='COMPLETED' AND s.customer_id=NEW.customer_id
 AND EXISTS(SELECT FROM sales_line l WHERE l.sale_id=s.id AND l.sku_id=NEW.sku_id)
 AND (NEW.unit_id IS NULL OR EXISTS(SELECT FROM sales_line_unit u WHERE u.sale_id=s.id AND u.sku_id=NEW.sku_id AND u.unit_id=NEW.unit_id)))
 THEN RAISE EXCEPTION 'Review the original complaint sale' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
CREATE OR REPLACE FUNCTION complaints_history_guard() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
 IF NOT EXISTS(SELECT FROM complaints_record c WHERE c.id=NEW.complaint_id AND c.branch_id=NEW.branch_id AND c.version=NEW.version
 AND ((NEW.action='CREATE' AND c.version=1 AND c.state='PENDING' AND c.created_by=NEW.actor_id) OR (NEW.action='EDIT' AND c.version>1 AND c.state='PENDING') OR (NEW.action='RESOLVE' AND c.version>1 AND c.state='RESOLVED')))
 THEN RAISE EXCEPTION 'Complaint history must match the current record' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
CREATE OR REPLACE FUNCTION complaints_reconcile() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
DECLARE expected_action text; linked boolean; customer_linked boolean;
BEGIN
 expected_action:=CASE WHEN TG_OP='INSERT' THEN 'CREATE' WHEN NEW.state='RESOLVED' THEN 'RESOLVE' ELSE 'EDIT' END;
 linked:=NEW.customer_id IS NOT NULL OR NEW.sku_id IS NOT NULL OR NEW.unit_id IS NOT NULL OR NEW.source_sale_id IS NOT NULL;
 customer_linked:=NEW.customer_id IS NOT NULL OR NEW.source_sale_id IS NOT NULL;
 IF expected_action='EDIT' THEN
  linked:=linked OR OLD.customer_id IS NOT NULL OR OLD.sku_id IS NOT NULL OR OLD.unit_id IS NOT NULL OR OLD.source_sale_id IS NOT NULL;
  customer_linked:=customer_linked OR OLD.customer_id IS NOT NULL OR OLD.source_sale_id IS NOT NULL;
 END IF;
 IF NOT EXISTS(SELECT FROM complaints_history h JOIN complaints_operation o ON o.result_ref=h.complaint_id AND o.result_version=h.version AND o.actor_id=h.actor_id AND o.request_key=h.request_key AND o.branch_id=h.branch_id AND o.action_key='complaints.'||lower(h.action)
 WHERE h.complaint_id=NEW.id AND h.branch_id=NEW.branch_id AND h.version=NEW.version AND h.action=expected_action
 AND (expected_action<>'CREATE' OR h.actor_id=NEW.created_by)
 AND o.lookup_required=(expected_action<>'RESOLVE' AND linked)
 AND o.customer_lookup_required=(expected_action<>'RESOLVE' AND customer_linked))
 THEN RAISE EXCEPTION 'Complaint history and operation must reconcile' USING ERRCODE='23514'; END IF;
 IF NEW.state='RESOLVED' THEN
  IF NOT EXISTS(SELECT FROM complaints_resolution r JOIN complaints_history h ON h.complaint_id=r.complaint_id AND h.version=NEW.version AND h.action='RESOLVE' AND h.actor_id=r.resolved_by AND h.branch_id=r.branch_id WHERE r.complaint_id=NEW.id AND r.branch_id=NEW.branch_id)
  THEN RAISE EXCEPTION 'Complaint resolution and history must reconcile' USING ERRCODE='23514'; END IF;
 ELSIF EXISTS(SELECT FROM complaints_resolution r WHERE r.complaint_id=NEW.id)
 THEN RAISE EXCEPTION 'Pending complaint cannot have a resolution' USING ERRCODE='23514'; END IF;
 RETURN NULL;
END $$;
DROP TRIGGER complaints_reconciled ON complaints_record;
CREATE CONSTRAINT TRIGGER complaints_reconciled AFTER INSERT OR UPDATE ON complaints_record DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION complaints_reconcile();
CREATE FUNCTION complaints_resolution_guard() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
 IF NOT EXISTS(SELECT FROM complaints_record WHERE id=NEW.complaint_id AND branch_id=NEW.branch_id AND state='RESOLVED' AND version>1)
 THEN RAISE EXCEPTION 'Resolve the pending complaint first' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER complaints_resolution_insert_check BEFORE INSERT ON complaints_resolution FOR EACH ROW EXECUTE FUNCTION complaints_resolution_guard();
CREATE TRIGGER complaints_resolution_immutable BEFORE UPDATE OR DELETE ON complaints_resolution FOR EACH ROW EXECUTE FUNCTION complaints_immutable();
INSERT INTO identity_actions(action_key,label,module_key,feature_label,kind,delivered,scope_kind,sensitive) VALUES
 ('complaints.edit','Edit pending complaints','complaints','Complaints','edit',true,'location',false),
 ('complaints.resolve','Resolve complaints','complaints','Complaints','action',true,'location',false);
SELECT id FROM identity_security_guard WHERE id=1 FOR UPDATE;
WITH defaults(template_key,action_key) AS (VALUES ('customer_service','complaints.edit'),('customer_service','complaints.resolve'))
INSERT INTO identity_role_actions(role_id,action_key)
 SELECT r.id,d.action_key FROM defaults d JOIN identity_roles r ON r.template_key=d.template_key
 JOIN identity_actions a ON a.action_key=d.action_key AND a.delivered AND a.scope_kind='location' AND NOT a.sensitive
 WHERE r.active AND NOT r.protected AND r.version=1 AND r.assignment_revision=1 AND NOT EXISTS(SELECT 1 FROM identity_users u WHERE u.role_id=r.id)
 ON CONFLICT DO NOTHING;
UPDATE identity_security_guard SET policy_version=policy_version+1 WHERE id=1;
`);}
export async function down(){throw new Error('Complaint recovery requires an approved forward fix or restore.');}
