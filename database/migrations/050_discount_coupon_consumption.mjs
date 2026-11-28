// BE10 US003: atomic coupon consumption owner, no sale route or future foreign key.
export const config={transaction:true};
export async function up(knex){await knex.raw(String.raw`
ALTER TABLE discounts_coupon_use ADD COLUMN request_digest text NOT NULL CHECK(request_digest ~ '^[0-9a-f]{64}$');
CREATE FUNCTION discounts_coupon_update_guard() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
DECLARE n bigint;
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Coupons must retain their history' USING ERRCODE='23514'; END IF;
 IF NEW.id<>OLD.id OR NEW.created_at<>OLD.created_at OR NEW.version<>OLD.version+1 OR NEW.updated_at<OLD.updated_at THEN RAISE EXCEPTION 'Coupon version must advance' USING ERRCODE='23514'; END IF;
 IF NEW.usage_limit IS NOT NULL AND NEW.usage_limit<9223372036854775807 THEN
  SELECT count(*) INTO n FROM (SELECT 1 FROM discounts_coupon_use WHERE coupon_id=OLD.id LIMIT NEW.usage_limit+1) AS bounded;
  IF n>NEW.usage_limit THEN RAISE EXCEPTION 'Coupon cap cannot be below committed uses' USING ERRCODE='23514',CONSTRAINT='discounts_coupon_cap_guard'; END IF;
 END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER discounts_coupon_update_protect BEFORE UPDATE OR DELETE ON discounts_coupon FOR EACH ROW EXECUTE FUNCTION discounts_coupon_update_guard();
CREATE FUNCTION discounts_use_insert_guard() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
DECLARE c discounts_coupon; r discounts_rule; v discounts_rule_revision; n bigint;
BEGIN
 SELECT * INTO r FROM discounts_rule WHERE id=NEW.rule_id FOR SHARE;
 SELECT * INTO c FROM discounts_coupon WHERE id=NEW.coupon_id FOR UPDATE;
 SELECT * INTO v FROM discounts_rule_revision WHERE rule_id=NEW.rule_id AND revision=NEW.rule_revision;
 NEW.occurred_at:=clock_timestamp();
 IF r.id IS NULL OR c.id IS NULL OR v.rule_id IS NULL OR c.rule_id<>r.id OR r.current_revision<>NEW.rule_revision OR c.version<>NEW.coupon_version
 OR NOT r.active OR NOT c.active OR NEW.occurred_at<v.valid_from OR (v.valid_to IS NOT NULL AND NEW.occurred_at>=v.valid_to)
 OR NEW.occurred_at<c.valid_from OR (c.valid_to IS NOT NULL AND NEW.occurred_at>=c.valid_to)
 OR NOT EXISTS(SELECT FROM locations_location WHERE id=NEW.branch_id AND type='BRANCH' AND active)
 THEN RAISE EXCEPTION 'Coupon selection is no longer applicable' USING ERRCODE='23514',CONSTRAINT='discounts_use_current_guard'; END IF;
 IF c.usage_limit IS NOT NULL THEN
  SELECT count(*) INTO n FROM (SELECT 1 FROM discounts_coupon_use WHERE coupon_id=c.id LIMIT c.usage_limit) AS bounded;
  IF n>=c.usage_limit THEN RAISE EXCEPTION 'Coupon has reached its use limit' USING ERRCODE='23514',CONSTRAINT='discounts_use_limit_guard'; END IF;
 END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER discounts_use_insert_protect BEFORE INSERT ON discounts_coupon_use FOR EACH ROW EXECUTE FUNCTION discounts_use_insert_guard();
INSERT INTO identity_actions(action_key,label,module_key,feature_label,kind,delivered,scope_kind,sensitive) VALUES
('discounts.coupons.usage_view','View coupon usage','discounts','Coupon usage','view',true,'location',false);
UPDATE identity_security_guard SET policy_version=policy_version+1 WHERE id=1;
`);}
export async function down(){throw new Error('Coupon consumption rollback requires approved recovery.');}
