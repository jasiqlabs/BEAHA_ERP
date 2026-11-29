// BE14 protected versioned policy authority. No real rule or enabled provider seeded.
export const config={transaction:true};
export async function up(knex){await knex.raw(String.raw`
CREATE FUNCTION finance_validity_policy_valid(rule jsonb) RETURNS boolean LANGUAGE plpgsql IMMUTABLE SET search_path=pg_catalog,public AS $$
DECLARE k text; issue jsonb; dates text[]:=ARRAY['ISO_DATE','DMY_SLASH','DMY_DASH','DMY_MONTH_NAME'];
BEGIN
 IF rule IS NULL OR jsonb_typeof(rule)<>'object' OR octet_length(rule::text)>2048 OR jsonb_typeof(rule->'kind') IS DISTINCT FROM 'string' OR NOT (rule \? 'issueDateFormat') THEN RETURN false; END IF;
 k=rule->>'kind';issue=rule->'issueDateFormat';
 IF issue<>'null'::jsonb AND (jsonb_typeof(issue)<>'string' OR NOT ((rule->>'issueDateFormat')=ANY(dates))) THEN RETURN false; END IF;
 IF k='NO_STATED_EXPIRY' THEN RETURN (rule-'kind'-'issueDateFormat')='{}'::jsonb; END IF;
 IF k='VALID_THROUGH_DATE' THEN RETURN (rule-'kind'-'issueDateFormat'-'expiryDateFormat')='{}'::jsonb AND coalesce(jsonb_typeof(rule->'expiryDateFormat')='string' AND (rule->>'expiryDateFormat')=ANY(dates),false); END IF;
 IF k='ISSUE_DATE_PLUS_CALENDAR_DAYS' THEN
  IF issue='null'::jsonb OR (rule-'kind'-'issueDateFormat'-'expectedValidityText'-'expiryOffsetDays')<>'{}'::jsonb OR jsonb_typeof(rule->'expectedValidityText') IS DISTINCT FROM 'string' OR jsonb_typeof(rule->'expiryOffsetDays') IS DISTINCT FROM 'number' OR (rule->>'expiryOffsetDays') !~ '^[1-9][0-9]{0,2}$' THEN RETURN false; END IF;
  RETURN (rule->>'expiryOffsetDays')::integer BETWEEN 1 AND 366 AND length(rule->>'expectedValidityText') BETWEEN 1 AND 256 AND btrim(rule->>'expectedValidityText')=rule->>'expectedValidityText' AND (rule->>'expectedValidityText') !~ '[[:cntrl:]]';
 END IF;
 RETURN false;
END $$;
CREATE TABLE finance_verified_policy (
 provider_id uuid NOT NULL REFERENCES finance_provider(id) ON DELETE RESTRICT,
 policy_revision varchar(64) NOT NULL CHECK(policy_revision~'^[0-9a-f]{64}$'),
 verification_ref varchar(64) NOT NULL CHECK(verification_ref~'^[0-9a-f]{64}$'),
 validity_rule jsonb NOT NULL CHECK(finance_validity_policy_valid(validity_rule)),
 net_paise_rule text NOT NULL CHECK(net_paise_rule IN ('EXACT_PAISE','HALF_UP_PAISE')),
 allocation_rule text NOT NULL CHECK(allocation_rule='EXPECTED_NET_ACTUAL_DP'),
 receipt_rule text NOT NULL CHECK(receipt_rule='SEPARATE_FINANCE_ALLOCATION_AND_ACTUAL_COLLECTION'),
 active boolean NOT NULL,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 retired_at timestamptz,
 PRIMARY KEY(provider_id,policy_revision),
 CHECK(active=(retired_at IS NULL))
);
CREATE UNIQUE INDEX finance_verified_policy_current ON finance_verified_policy(provider_id) WHERE active;
CREATE FUNCTION finance_verified_policy_protect() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
 IF current_user<>'beaha_migrator' OR TG_OP='DELETE' THEN RAISE EXCEPTION 'Finance policy requires protected approval' USING ERRCODE='23514'; END IF;
 IF TG_OP='INSERT' THEN
  IF NOT NEW.active OR NEW.retired_at IS NOT NULL THEN RAISE EXCEPTION 'New verified finance policy must be active' USING ERRCODE='23514'; END IF;
 ELSE
  IF NOT OLD.active OR NEW.active OR to_jsonb(NEW)-'active'-'retired_at' IS DISTINCT FROM to_jsonb(OLD)-'active'-'retired_at' THEN RAISE EXCEPTION 'Finance policy history is immutable; only retirement is allowed' USING ERRCODE='23514'; END IF;
  NEW.retired_at=clock_timestamp();
 END IF;
 -- Protected operator must acquire this guard before policy rows; matches
 -- existing verified tax/series provisioning order and revokes stale lookups.
 UPDATE identity_security_guard SET policy_version=policy_version+1 WHERE id=1;
 IF NOT FOUND THEN RAISE EXCEPTION 'Identity policy guard is unavailable' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER finance_verified_policy_guard BEFORE INSERT OR UPDATE OR DELETE ON finance_verified_policy FOR EACH ROW EXECUTE FUNCTION finance_verified_policy_protect();
ALTER TABLE finance_provider_revision ADD CONSTRAINT finance_provider_policy_fk FOREIGN KEY(provider_id,finance_policy_revision) REFERENCES finance_verified_policy(provider_id,policy_revision) ON DELETE RESTRICT;
ALTER TABLE finance_do_evidence ADD CONSTRAINT finance_do_evidence_policy_fk FOREIGN KEY(provider_id,policy_revision) REFERENCES finance_verified_policy(provider_id,policy_revision) ON DELETE RESTRICT;
CREATE FUNCTION finance_provider_verified_policy_required() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
 IF NEW.status='ENABLED' THEN
  PERFORM 1 FROM public.finance_verified_policy p WHERE p.provider_id=NEW.provider_id AND p.policy_revision=NEW.finance_policy_revision AND p.active FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Current verified finance policy is required' USING ERRCODE='23514'; END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER finance_provider_policy_required BEFORE INSERT ON finance_provider_revision FOR EACH ROW EXECUTE FUNCTION finance_provider_verified_policy_required();
CREATE FUNCTION finance_evidence_verified_policy_required() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
 PERFORM 1 FROM public.finance_verified_policy p WHERE p.provider_id=NEW.provider_id AND p.policy_revision=NEW.policy_revision AND p.active FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Current verified finance policy is required' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER finance_evidence_policy_required BEFORE INSERT ON finance_do_evidence FOR EACH ROW EXECUTE FUNCTION finance_evidence_verified_policy_required();
REVOKE ALL ON FUNCTION finance_provider_verified_policy_required() FROM PUBLIC;
REVOKE ALL ON FUNCTION finance_evidence_verified_policy_required() FROM PUBLIC;
`);}
export async function down(){throw new Error('Verified finance policy rollback requires approved recovery.');}
