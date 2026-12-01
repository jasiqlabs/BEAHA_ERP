// BE19 US001: registration and immutable operation/history; later lifecycle actions not delivered.
export const config={transaction:true};
export async function up(knex){await knex.raw(String.raw`
CREATE TABLE complaints_record (
 id uuid PRIMARY KEY,number bigint GENERATED ALWAYS AS IDENTITY UNIQUE CHECK(number>0),
 branch_id uuid NOT NULL,branch_type text NOT NULL DEFAULT 'BRANCH' CHECK(branch_type='BRANCH'),
 FOREIGN KEY(branch_id,branch_type) REFERENCES locations_location(id,type) ON DELETE RESTRICT,
 customer_id uuid REFERENCES customers_customer(id) ON DELETE RESTRICT,
 customer_name varchar(120) NOT NULL CHECK(length(btrim(customer_name))>0),
 mobile_e164 varchar(13) NOT NULL CHECK(mobile_e164~'^[+]91[6-9][0-9]{9}$'),
 address varchar(500) NOT NULL CHECK(length(btrim(address))>0),
 sku_id uuid REFERENCES products_sku(id) ON DELETE RESTRICT,
 product_name varchar(160) NOT NULL CHECK(length(btrim(product_name))>0),
 brand_name varchar(120),company_name varchar(120),category_name varchar(120),
 unit_id uuid REFERENCES inventory_unit(id) ON DELETE RESTRICT,
 serial_display varchar(120),imei_display varchar(15) CHECK(imei_display~'^[0-9]{15}$'),
 source_sale_id uuid REFERENCES sales_document(id) ON DELETE RESTRICT,
 complaint_kind text NOT NULL CHECK(complaint_kind IN ('WARRANTY','SERVICE')),
 state text NOT NULL DEFAULT 'PENDING' CONSTRAINT complaints_state_check CHECK(state='PENDING'),
 description varchar(2000) NOT NULL CHECK(length(btrim(description))>0),
 version bigint NOT NULL DEFAULT 1 CHECK(version>0),created_by uuid NOT NULL REFERENCES identity_users(id) ON DELETE RESTRICT,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 UNIQUE(id,branch_id),CHECK(updated_at>=created_at),
 CHECK(unit_id IS NULL OR (sku_id IS NOT NULL AND serial_display IS NOT NULL AND length(btrim(serial_display))>0)),
 CHECK(source_sale_id IS NULL OR (customer_id IS NOT NULL AND sku_id IS NOT NULL)),
 FOREIGN KEY(unit_id,sku_id) REFERENCES inventory_unit(id,sku_id) ON DELETE RESTRICT
);
CREATE INDEX complaints_branch_date ON complaints_record(branch_id,created_at DESC,id);
CREATE INDEX complaints_branch_state_date ON complaints_record(branch_id,state,created_at DESC,id);
CREATE INDEX complaints_branch_sku ON complaints_record(branch_id,sku_id,created_at DESC,id);
CREATE INDEX complaints_branch_mobile ON complaints_record(branch_id,mobile_e164);
CREATE INDEX complaints_branch_serial ON complaints_record(branch_id,lower(serial_display));
CREATE TABLE complaints_history (
 id uuid PRIMARY KEY,complaint_id uuid NOT NULL,branch_id uuid NOT NULL,actor_id uuid NOT NULL REFERENCES identity_users(id) ON DELETE RESTRICT,
 action text NOT NULL CONSTRAINT complaints_history_action_check CHECK(action='CREATE'),
 at timestamptz NOT NULL DEFAULT clock_timestamp(),version bigint NOT NULL CHECK(version>0),request_key uuid NOT NULL,
 safe_changes jsonb NOT NULL CHECK(jsonb_typeof(safe_changes)='object'),
 UNIQUE(complaint_id,version),FOREIGN KEY(complaint_id,branch_id) REFERENCES complaints_record(id,branch_id) ON DELETE RESTRICT
);
CREATE TABLE complaints_operation (
 actor_id uuid NOT NULL REFERENCES identity_users(id) ON DELETE RESTRICT,
 action_key text NOT NULL CONSTRAINT complaints_operation_action_check CHECK(action_key='complaints.create'),
 request_key uuid NOT NULL,branch_id uuid NOT NULL,payload_digest bytea NOT NULL CHECK(octet_length(payload_digest)=32),
 result_ref uuid NOT NULL,result_version bigint NOT NULL CHECK(result_version>0),
 completed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 lookup_required boolean NOT NULL,customer_lookup_required boolean NOT NULL,
 PRIMARY KEY(actor_id,action_key,request_key),UNIQUE(result_ref,result_version),
 FOREIGN KEY(result_ref,branch_id) REFERENCES complaints_record(id,branch_id) ON DELETE RESTRICT,
 FOREIGN KEY(result_ref,result_version) REFERENCES complaints_history(complaint_id,version) ON DELETE RESTRICT
);
CREATE FUNCTION complaints_immutable() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN RAISE EXCEPTION 'Complaint history must be retained' USING ERRCODE='23514'; END $$;
CREATE FUNCTION complaints_record_guard() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
 IF TG_OP<>'INSERT' THEN RAISE EXCEPTION 'Complaint registration must be retained' USING ERRCODE='23514'; END IF;
 IF NEW.state<>'PENDING' OR NEW.version<>1 OR NOT EXISTS(SELECT FROM locations_location WHERE id=NEW.branch_id AND type='BRANCH' AND active)
 THEN RAISE EXCEPTION 'Choose an active branch and new complaint' USING ERRCODE='23514'; END IF;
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
CREATE TRIGGER complaints_record_protect BEFORE INSERT OR UPDATE OR DELETE ON complaints_record FOR EACH ROW EXECUTE FUNCTION complaints_record_guard();
CREATE TRIGGER complaints_history_immutable BEFORE UPDATE OR DELETE ON complaints_history FOR EACH ROW EXECUTE FUNCTION complaints_immutable();
CREATE TRIGGER complaints_operation_immutable BEFORE UPDATE OR DELETE ON complaints_operation FOR EACH ROW EXECUTE FUNCTION complaints_immutable();
CREATE FUNCTION complaints_reconcile() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
 IF NOT EXISTS(SELECT FROM complaints_history h JOIN complaints_operation o ON o.result_ref=h.complaint_id AND o.result_version=h.version AND o.actor_id=h.actor_id AND o.request_key=h.request_key AND o.branch_id=h.branch_id AND o.action_key='complaints.'||lower(h.action)
 WHERE h.complaint_id=NEW.id AND h.branch_id=NEW.branch_id AND h.version=NEW.version AND h.actor_id=NEW.created_by AND h.action='CREATE'
 AND o.lookup_required=(NEW.customer_id IS NOT NULL OR NEW.sku_id IS NOT NULL OR NEW.unit_id IS NOT NULL OR NEW.source_sale_id IS NOT NULL)
 AND o.customer_lookup_required=(NEW.customer_id IS NOT NULL OR NEW.source_sale_id IS NOT NULL))
 THEN RAISE EXCEPTION 'Complaint history and operation must reconcile' USING ERRCODE='23514'; END IF;
 RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER complaints_reconciled AFTER INSERT ON complaints_record DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION complaints_reconcile();
CREATE FUNCTION complaints_history_guard() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
 IF NOT EXISTS(SELECT FROM complaints_record c WHERE c.id=NEW.complaint_id AND c.branch_id=NEW.branch_id AND c.version=NEW.version AND c.created_by=NEW.actor_id)
 THEN RAISE EXCEPTION 'Complaint history must match the current record' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER complaints_history_insert_check BEFORE INSERT ON complaints_history FOR EACH ROW EXECUTE FUNCTION complaints_history_guard();
INSERT INTO identity_actions(action_key,label,module_key,feature_label,kind,delivered,scope_kind,sensitive) VALUES
('complaints.view','View complaints','complaints','Complaints','view',true,'location',false),
('complaints.create','Register complaints','complaints','Complaints','create',true,'location',false),
('complaints.lookup','Look up complaint devices and customers','complaints','Complaints','action',true,'location',false),
('complaints.history','View complaint history','complaints','Complaints','view',true,'location',false);
SELECT id FROM identity_security_guard WHERE id=1 FOR UPDATE;
WITH defaults(template_key,action_key) AS (VALUES
 ('customer_service','complaints.view'),('customer_service','complaints.create'),('customer_service','complaints.lookup'),('customer_service','complaints.history'),('customer_service','customers.lookup'),
 ('admin_general_manager','complaints.view'),('branch_manager','complaints.view'))
INSERT INTO identity_role_actions(role_id,action_key)
 SELECT r.id,d.action_key FROM defaults d JOIN identity_roles r ON r.template_key=d.template_key
 JOIN identity_actions a ON a.action_key=d.action_key AND a.delivered AND a.scope_kind='location' AND NOT a.sensitive
 WHERE r.active AND NOT r.protected AND r.version=1 AND r.assignment_revision=1 AND NOT EXISTS(SELECT 1 FROM identity_users u WHERE u.role_id=r.id)
 ON CONFLICT DO NOTHING;
UPDATE identity_security_guard SET policy_version=policy_version+1 WHERE id=1;

`);}
export async function down(){throw new Error('Complaint recovery requires an approved forward fix or restore.');}
