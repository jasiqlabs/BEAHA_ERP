// BE14 draft versioned declarative layout; no active finance or credential data.
export const config={transaction:true};
export async function up(knex){await knex.raw(String.raw`
CREATE FUNCTION finance_provider_layout_valid(labels jsonb,rules jsonb) RETURNS boolean LANGUAGE plpgsql IMMUTABLE SET search_path=pg_catalog,public AS $$
DECLARE k text; v jsonb; off_n integer; count_n integer; money boolean;
BEGIN
 IF rules IS NULL OR jsonb_typeof(rules)<>'object' OR octet_length(rules::text)>8192 THEN RETURN false; END IF;
 IF rules='{}'::jsonb THEN RETURN true; END IF;
 IF labels IS NULL OR jsonb_typeof(labels)<>'object' THEN RETURN false; END IF;
 FOR k,v IN SELECT key,value FROM jsonb_each(rules) LOOP
  IF k NOT IN ('doNumber','netDisbursement','financedAmount','lenderDownPayment','collectedDownPayment','totalDownPayment','deductions','applicationReference','loanReference','validityText') OR NOT (labels \? k) OR jsonb_typeof(v)<>'object' THEN RETURN false; END IF;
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
ALTER TABLE finance_provider_revision ADD COLUMN layout_rules jsonb NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE finance_provider_revision ADD CONSTRAINT finance_provider_layout_rules_valid CHECK(finance_provider_layout_valid(format_labels,layout_rules));
`);}
export async function down(){throw new Error('Finance provider layout rollback requires approved recovery.');}
