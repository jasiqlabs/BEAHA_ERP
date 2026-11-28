// BE10 US001: versioned discount rules and coupon configuration.
export const config={transaction:true};
export async function up(knex){await knex.raw(String.raw`
CREATE TABLE discounts_rule (
 id uuid PRIMARY KEY,name varchar(120) NOT NULL CHECK(length(trim(name))>0),active boolean NOT NULL,
 current_revision bigint NOT NULL CHECK(current_revision>0),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),updated_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE discounts_rule_revision (
 rule_id uuid NOT NULL REFERENCES discounts_rule(id) ON DELETE RESTRICT,revision bigint NOT NULL CHECK(revision>0),
 application text NOT NULL CHECK(application IN ('ITEM','BILL')),value_kind text NOT NULL CHECK(value_kind IN ('FIXED_MINOR','PERCENT_BPS')),
 value bigint NOT NULL CHECK(value>0),valid_from timestamptz NOT NULL,valid_to timestamptz,
 all_skus boolean NOT NULL,all_roles boolean NOT NULL,created_by uuid NOT NULL REFERENCES identity_users(id) ON DELETE RESTRICT,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),PRIMARY KEY(rule_id,revision),
 CHECK(value_kind<>'PERCENT_BPS' OR value<=10000),CHECK(valid_to IS NULL OR valid_to>valid_from)
);
ALTER TABLE discounts_rule ADD CONSTRAINT discounts_current_revision_fk FOREIGN KEY(id,current_revision) REFERENCES discounts_rule_revision(rule_id,revision) DEFERRABLE INITIALLY DEFERRED;
CREATE TABLE discounts_rule_sku (
 rule_id uuid NOT NULL,revision bigint NOT NULL,sku_id uuid NOT NULL REFERENCES products_sku(id) ON DELETE RESTRICT,
 PRIMARY KEY(rule_id,revision,sku_id),FOREIGN KEY(rule_id,revision) REFERENCES discounts_rule_revision(rule_id,revision) ON DELETE RESTRICT
);
CREATE TABLE discounts_rule_role (
 rule_id uuid NOT NULL,revision bigint NOT NULL,role_id uuid NOT NULL REFERENCES identity_roles(id) ON DELETE RESTRICT,
 PRIMARY KEY(rule_id,revision,role_id),FOREIGN KEY(rule_id,revision) REFERENCES discounts_rule_revision(rule_id,revision) ON DELETE RESTRICT
);
CREATE TABLE discounts_coupon (
 id uuid PRIMARY KEY,code varchar(80) NOT NULL CHECK(length(trim(code))>0),
 code_key varchar(80) GENERATED ALWAYS AS (upper(trim(code))) STORED UNIQUE,
 rule_id uuid NOT NULL REFERENCES discounts_rule(id) ON DELETE RESTRICT,active boolean NOT NULL,
 valid_from timestamptz NOT NULL,valid_to timestamptz,usage_limit bigint CHECK(usage_limit>0),
 version bigint NOT NULL CHECK(version>0),created_at timestamptz NOT NULL DEFAULT clock_timestamp(),updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 CHECK(valid_to IS NULL OR valid_to>valid_from)
);
CREATE TABLE discounts_operation (
 actor_id uuid NOT NULL REFERENCES identity_users(id) ON DELETE RESTRICT,action_key text NOT NULL CHECK(action_key IN ('discounts.rules.manage','discounts.coupons.manage')),
 request_key uuid NOT NULL,digest bytea NOT NULL CHECK(octet_length(digest)=32),result_ref uuid NOT NULL,result_version bigint NOT NULL CHECK(result_version>0),
 completed_at timestamptz NOT NULL DEFAULT clock_timestamp(),PRIMARY KEY(actor_id,action_key,request_key)
);
CREATE TABLE discounts_audit (
 id uuid PRIMARY KEY,actor_id uuid NOT NULL REFERENCES identity_users(id) ON DELETE RESTRICT,action_key text NOT NULL,
 target_id uuid NOT NULL,version bigint NOT NULL CHECK(version>0),request_key uuid NOT NULL,
 safe_changes jsonb NOT NULL CHECK(jsonb_typeof(safe_changes)='object'),occurred_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX discounts_rule_directory ON discounts_rule(lower(name),id);
CREATE INDEX discounts_coupon_rule ON discounts_coupon(rule_id,id);
CREATE UNIQUE INDEX discounts_audit_target_version ON discounts_audit(action_key,target_id,version);
CREATE INDEX discounts_coupon_directory ON discounts_coupon(lower(code),id);
CREATE FUNCTION discounts_immutable() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN RAISE EXCEPTION 'Discount history is immutable' USING ERRCODE='23514'; END; $$;
CREATE TRIGGER discounts_revision_immutable BEFORE UPDATE OR DELETE ON discounts_rule_revision FOR EACH ROW EXECUTE FUNCTION discounts_immutable();
CREATE TRIGGER discounts_sku_immutable BEFORE UPDATE OR DELETE ON discounts_rule_sku FOR EACH ROW EXECUTE FUNCTION discounts_immutable();
CREATE TRIGGER discounts_role_immutable BEFORE UPDATE OR DELETE ON discounts_rule_role FOR EACH ROW EXECUTE FUNCTION discounts_immutable();
CREATE TRIGGER discounts_operation_immutable BEFORE UPDATE OR DELETE ON discounts_operation FOR EACH ROW EXECUTE FUNCTION discounts_immutable();
CREATE TRIGGER discounts_audit_immutable BEFORE UPDATE OR DELETE ON discounts_audit FOR EACH ROW EXECUTE FUNCTION discounts_immutable();
CREATE FUNCTION discounts_current_guard() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Discount records must be retained' USING ERRCODE='23514'; END IF;
 IF NEW.id<>OLD.id OR NEW.created_at<>OLD.created_at OR NEW.current_revision<>OLD.current_revision+1 OR NEW.updated_at<OLD.updated_at THEN RAISE EXCEPTION 'Discount revision must advance' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER discounts_rule_guard BEFORE UPDATE OR DELETE ON discounts_rule FOR EACH ROW EXECUTE FUNCTION discounts_current_guard();
CREATE FUNCTION discounts_set_insert_guard() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM discounts_rule WHERE id=NEW.rule_id AND current_revision=NEW.revision FOR SHARE)
 OR EXISTS(SELECT 1 FROM discounts_audit WHERE action_key='discounts.rules.manage' AND target_id=NEW.rule_id AND version=NEW.revision)
 THEN RAISE EXCEPTION 'Historical discount eligibility is protected' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER discounts_sku_insert_guard BEFORE INSERT ON discounts_rule_sku FOR EACH ROW EXECUTE FUNCTION discounts_set_insert_guard();
CREATE TRIGGER discounts_role_insert_guard BEFORE INSERT ON discounts_rule_role FOR EACH ROW EXECUTE FUNCTION discounts_set_insert_guard();
CREATE FUNCTION discounts_revision_scope() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
DECLARE r discounts_rule_revision;
BEGIN
 SELECT * INTO r FROM discounts_rule_revision WHERE rule_id=NEW.rule_id AND revision=NEW.revision;
 IF r.all_skus = EXISTS(SELECT 1 FROM discounts_rule_sku WHERE rule_id=r.rule_id AND revision=r.revision)
 OR r.all_roles = EXISTS(SELECT 1 FROM discounts_rule_role WHERE rule_id=r.rule_id AND revision=r.revision)
 THEN RAISE EXCEPTION 'Select all or a finite eligibility set' USING ERRCODE='23514'; END IF;
 RETURN NULL;
END; $$;
CREATE CONSTRAINT TRIGGER discounts_scope_revision AFTER INSERT ON discounts_rule_revision DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION discounts_revision_scope();
CREATE CONSTRAINT TRIGGER discounts_scope_sku AFTER INSERT ON discounts_rule_sku DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION discounts_revision_scope();
CREATE CONSTRAINT TRIGGER discounts_scope_role AFTER INSERT ON discounts_rule_role DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION discounts_revision_scope();
INSERT INTO identity_actions(action_key,label,module_key,feature_label,kind,delivered,scope_kind,sensitive) VALUES
('discounts.rules.view','View discount rules','discounts','Discount rules','view',true,'organization',false),
('discounts.rules.manage','Manage discount rules','discounts','Discount rules','action',true,'organization',true),
('discounts.coupons.view','View coupons','discounts','Coupons','view',true,'organization',false),
('discounts.coupons.manage','Manage coupons','discounts','Coupons','action',true,'organization',true);
UPDATE identity_security_guard SET policy_version=policy_version+1 WHERE id=1;
`);}
export async function down(){throw new Error('Discount configuration rollback requires approved recovery.');}
