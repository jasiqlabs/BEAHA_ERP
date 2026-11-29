// BE14 US001: immutable scoped lookup evidence, not a finance sale or DO use.
export const config={transaction:true};
export async function up(knex){await knex.raw(String.raw`
CREATE TABLE finance_do_evidence (
 id uuid PRIMARY KEY,
 actor_id uuid NOT NULL REFERENCES identity_users(id) ON DELETE RESTRICT,
 branch_id uuid NOT NULL,
 branch_type text NOT NULL DEFAULT 'BRANCH' CHECK(branch_type='BRANCH'),
 customer_id uuid NOT NULL REFERENCES customers_customer(id) ON DELETE RESTRICT,
 provider_id uuid NOT NULL,
 provider_revision bigint NOT NULL,
 policy_revision varchar(64) NOT NULL CHECK(policy_revision~'^[A-Za-z0-9_-]{1,64}$'),
 quote_digest bytea NOT NULL CHECK(octet_length(quote_digest)=32),
 quote_expires_at timestamptz NOT NULL,
 request_key uuid NOT NULL,
 request_digest bytea NOT NULL CHECK(octet_length(request_digest)=32),
 do_number varchar(256) COLLATE "C" NOT NULL CHECK(length(do_number)>0 AND btrim(do_number)=do_number),
 fields jsonb NOT NULL CHECK(jsonb_typeof(fields)='object' AND fields \?& ARRAY['doNumber','netDisbursement','financedAmount','lenderDownPayment','collectedDownPayment','totalDownPayment','deductions','applicationReference','loanReference','validityText','issueDate'] AND fields->>'doNumber'=do_number AND jsonb_typeof(fields->'doNumber')='string' AND jsonb_typeof(fields->'netDisbursement')='string'),
 message_ref varchar(10) NOT NULL CHECK(message_ref~'^[1-9][0-9]{0,9}$' AND message_ref::bigint<=4294967295),
 source_revision varchar(21) NOT NULL CHECK(source_revision~'^[1-9][0-9]{0,9}:[1-9][0-9]{0,9}$' AND split_part(source_revision,':',2)=message_ref AND split_part(source_revision,':',1)::bigint<=4294967295),
 document_digest bytea NOT NULL CHECK(octet_length(document_digest)=32),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 expires_at timestamptz NOT NULL,
 source_expires_at timestamptz,
 UNIQUE(actor_id,request_key),
 FOREIGN KEY(branch_id,branch_type) REFERENCES locations_location(id,type) ON DELETE RESTRICT,
 FOREIGN KEY(provider_id,provider_revision) REFERENCES finance_provider_revision(provider_id,revision) ON DELETE RESTRICT,
 CHECK(expires_at>created_at AND quote_expires_at>created_at AND quote_expires_at<=created_at+interval '5 minutes' AND expires_at<=quote_expires_at AND (source_expires_at IS NULL OR expires_at<=source_expires_at))
);
CREATE FUNCTION finance_do_evidence_guard() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
DECLARE current_row finance_provider; config finance_provider_revision; k text; v jsonb;
BEGIN
 IF TG_OP<>'INSERT' THEN RAISE EXCEPTION 'Finance lookup evidence is immutable' USING ERRCODE='23514'; END IF;
 SELECT * INTO STRICT current_row FROM finance_provider WHERE id=NEW.provider_id FOR SHARE;
 SELECT * INTO STRICT config FROM finance_provider_revision WHERE provider_id=NEW.provider_id AND revision=NEW.provider_revision;
 IF current_row.current_revision<>NEW.provider_revision OR config.status<>'ENABLED' OR config.finance_policy_revision IS DISTINCT FROM NEW.policy_revision OR NEW.expires_at<=clock_timestamp() THEN RAISE EXCEPTION 'Current finance review is required' USING ERRCODE='23514'; END IF;
 FOR k,v IN SELECT key,value FROM jsonb_each(NEW.fields) LOOP
  IF k NOT IN ('doNumber','netDisbursement','financedAmount','lenderDownPayment','collectedDownPayment','totalDownPayment','deductions','applicationReference','loanReference','validityText','issueDate') OR jsonb_typeof(v) NOT IN ('string','null') THEN RAISE EXCEPTION 'Invalid finance evidence fields' USING ERRCODE='23514'; END IF;
  IF jsonb_typeof(v)='string' AND (length(v#>>'{}') NOT BETWEEN 1 AND 256 OR btrim(v#>>'{}')<>(v#>>'{}') OR (k IN ('netDisbursement','financedAmount','lenderDownPayment','collectedDownPayment','totalDownPayment','deductions') AND (v#>>'{}') !~ '^(0|[1-9][0-9]{0,14})(\.[0-9]{1,6})?$')) THEN RAISE EXCEPTION 'Invalid finance evidence values' USING ERRCODE='23514'; END IF;
 END LOOP;
 RETURN NEW;
END $$;
CREATE TRIGGER finance_do_evidence_protect BEFORE INSERT OR UPDATE OR DELETE ON finance_do_evidence FOR EACH ROW EXECUTE FUNCTION finance_do_evidence_guard();
`);}
export async function down(){throw new Error('Finance evidence rollback requires approved recovery.');}
