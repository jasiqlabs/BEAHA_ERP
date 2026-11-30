// BE14: explicit protected source identity policy and literal source mapping; no real policy seeded.
export const config={transaction:true};
export async function up(knex){await knex.raw(String.raw`
CREATE OR REPLACE FUNCTION finance_provider_revision_guard() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
DECLARE current_row finance_provider; label_count integer; distinct_count integer;
BEGIN
 IF TG_OP<>'INSERT' THEN RAISE EXCEPTION 'Finance provider revisions are immutable' USING ERRCODE='23514'; END IF;
 SELECT * INTO STRICT current_row FROM finance_provider WHERE id=NEW.provider_id FOR UPDATE;
 IF current_row.current_revision<>NEW.revision THEN RAISE EXCEPTION 'Only the next current revision may be added' USING ERRCODE='23514'; END IF;
 IF NEW.revision=1 AND NEW.status<>'DRAFT' THEN RAISE EXCEPTION 'A new provider starts as draft' USING ERRCODE='23514'; END IF;
 IF NEW.created_by IS NULL AND NOT (
  (NEW.provider_id='52c9664b-23dc-4b51-8e89-cb7ad3250001'::uuid AND current_row.code='bajaj' AND NEW.name='Bajaj Finance') OR
  (NEW.provider_id='52c9664b-23dc-4b51-8e89-cb7ad3250002'::uuid AND current_row.code='samsung' AND NEW.name='Samsung Finance+') OR
  (NEW.provider_id='52c9664b-23dc-4b51-8e89-cb7ad3250003'::uuid AND current_row.code='hdbfs' AND NEW.name='HDB Financial Services') OR
  (NEW.provider_id='52c9664b-23dc-4b51-8e89-cb7ad3250004'::uuid AND current_row.code='idfc' AND NEW.name='IDFC FIRST Bank')
 ) THEN RAISE EXCEPTION 'Provider configuration requires an accountable actor' USING ERRCODE='23514'; END IF;
 IF NEW.format_labels IS NOT NULL THEN
  IF EXISTS(SELECT FROM jsonb_each(NEW.format_labels) AS e(key,value) WHERE e.key NOT IN ('doNumber','netDisbursement','financedAmount','lenderDownPayment','collectedDownPayment','totalDownPayment','deductions','applicationReference','loanReference','validityText','issueDate','customerMobile','deviceIMEI') OR jsonb_typeof(e.value)<>'string' OR length(e.value#>>'{}') NOT BETWEEN 1 AND 120 OR (e.value#>>'{}')<>btrim(e.value#>>'{}')) THEN
   RAISE EXCEPTION 'Invalid finance field mapping' USING ERRCODE='23514';
  END IF;
  SELECT count(*),count(DISTINCT lower(regexp_replace(value#>>'{}',' +',' ','g'))) INTO label_count,distinct_count FROM jsonb_each(NEW.format_labels);
  IF label_count<>distinct_count THEN RAISE EXCEPTION 'Finance field labels must be distinct' USING ERRCODE='23514'; END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE OR REPLACE FUNCTION finance_provider_layout_valid(labels jsonb,rules jsonb) RETURNS boolean LANGUAGE plpgsql IMMUTABLE SET search_path=pg_catalog,public AS $$
DECLARE k text; v jsonb; off_n integer; count_n integer; money boolean;
BEGIN
 IF rules IS NULL OR jsonb_typeof(rules)<>'object' OR octet_length(rules::text)>8192 THEN RETURN false; END IF;
 IF rules='{}'::jsonb THEN RETURN true; END IF;
 IF labels IS NULL OR jsonb_typeof(labels)<>'object' THEN RETURN false; END IF;
 FOR k,v IN SELECT key,value FROM jsonb_each(rules) LOOP
  IF k NOT IN ('doNumber','netDisbursement','financedAmount','lenderDownPayment','collectedDownPayment','totalDownPayment','deductions','applicationReference','loanReference','validityText','issueDate','customerMobile','deviceIMEI') OR NOT (labels \? k) OR jsonb_typeof(v)<>'object' THEN RETURN false; END IF;
  IF NOT (v \?& ARRAY['offset','allowIdenticalRepeat']) OR EXISTS(SELECT FROM jsonb_object_keys(v) AS x(key) WHERE x.key NOT IN ('offset','allowIdenticalRepeat','valueCount')) OR jsonb_typeof(v->'offset')<>'number' OR jsonb_typeof(v->'allowIdenticalRepeat')<>'boolean' OR (v->>'offset') !~ '^[1-4]$' THEN RETURN false; END IF;
  off_n=(v->>'offset')::integer;
  money=k IN ('netDisbursement','financedAmount','lenderDownPayment','collectedDownPayment','totalDownPayment','deductions');
  IF v \? 'valueCount' THEN
   IF NOT money OR jsonb_typeof(v->'valueCount')<>'number' OR (v->>'valueCount') !~ '^[1-4]$' THEN RETURN false; END IF;
   count_n=(v->>'valueCount')::integer;
  ELSE count_n=1; END IF;
  IF money AND off_n>count_n THEN RETURN false; END IF;
 END LOOP;
 RETURN true;
END $$;
ALTER TABLE finance_verified_policy ADD COLUMN identity_rule jsonb;
ALTER TABLE finance_verified_policy ADD CONSTRAINT finance_verified_identity_rule_shape CHECK (identity_rule IS NULL OR (jsonb_typeof(identity_rule)='object' AND identity_rule \?& ARRAY['customerMobile','deviceIMEI'] AND (identity_rule-'customerMobile'-'deviceIMEI')='{}'::jsonb AND jsonb_typeof(identity_rule->'customerMobile')='string' AND jsonb_typeof(identity_rule->'deviceIMEI')='string' AND identity_rule->>'customerMobile' IN ('MATCH_INDIAN_MOBILE','NOT_PRESENT') AND identity_rule->>'deviceIMEI' IN ('MATCH_SINGLE_DEVICE_IMEI','NOT_PRESENT')));
ALTER TABLE finance_verified_policy ADD CONSTRAINT finance_verified_identity_required CHECK (NOT active OR identity_rule IS NOT NULL) NOT VALID;
`);}
export async function down(){throw new Error('Finance source identity rollback requires approved recovery.');}
