// Append-only sales later-settlement candidate. No posting grant or route activation.
export const config={transaction:true};
export async function up(knex){await knex.raw(String.raw`
ALTER TABLE sales_document ADD CONSTRAINT sales_document_settlement_source_key UNIQUE(id,branch_id,customer_id);
CREATE TABLE sales_later_settlement (
 id uuid PRIMARY KEY,
 document_id uuid NOT NULL, branch_id uuid NOT NULL, customer_id uuid NOT NULL,
 actor_id uuid NOT NULL REFERENCES identity_users(id) ON DELETE RESTRICT,
 kind text NOT NULL CHECK(kind IN ('RECORD','REVERSE')),
 request_key uuid NOT NULL, digest bytea NOT NULL CHECK(octet_length(digest)=32),
 amount_minor bigint NOT NULL CHECK(amount_minor>0),
 mode text NOT NULL CHECK(mode IN ('CASH','UPI','CARD')),
 reference_display varchar(120) CHECK(reference_display IS NULL OR (reference_display=btrim(reference_display) AND reference_display<>'')),
 remarks varchar(500) CHECK(remarks IS NULL OR (remarks=btrim(remarks) AND remarks<>'')),
 reason varchar(500) CHECK(reason IS NULL OR (reason=btrim(reason) AND reason<>'')),
 reverse_of uuid,
 business_date date NOT NULL,
 recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 ordinal bigint NOT NULL CHECK(ordinal>0),
 document_display varchar(120) NOT NULL CHECK(document_display=btrim(document_display) AND document_display<>''),
 template_revision varchar(160) NOT NULL CHECK(template_revision=btrim(template_revision) AND template_revision<>''),
 document_snapshot jsonb NOT NULL CHECK(jsonb_typeof(document_snapshot)='object' AND document_snapshot<>'{}'::jsonb),
 before_due_minor bigint NOT NULL CHECK(before_due_minor>=0),
 after_due_minor bigint NOT NULL CHECK(after_due_minor>=0),
 UNIQUE(actor_id,kind,request_key), UNIQUE(document_id,ordinal),
 UNIQUE(document_id,document_display), UNIQUE(document_id,id),
 FOREIGN KEY(document_id,branch_id,customer_id) REFERENCES sales_document(id,branch_id,customer_id) ON DELETE RESTRICT,
 FOREIGN KEY(document_id,reverse_of) REFERENCES sales_later_settlement(document_id,id) ON DELETE RESTRICT,
 CHECK((kind='RECORD' AND reverse_of IS NULL AND reason IS NULL AND before_due_minor::numeric-after_due_minor=amount_minor)
    OR (kind='REVERSE' AND reverse_of IS NOT NULL AND reason IS NOT NULL AND remarks IS NULL AND after_due_minor::numeric-before_due_minor=amount_minor)),
 CHECK(reverse_of IS NULL OR reverse_of<>id)
);
CREATE UNIQUE INDEX sales_later_settlement_one_reversal ON sales_later_settlement(reverse_of) WHERE reverse_of IS NOT NULL;
CREATE INDEX sales_later_settlement_document_time ON sales_later_settlement(document_id,recorded_at,id);
CREATE INDEX sales_later_settlement_location_time ON sales_later_settlement(branch_id,recorded_at,id);
CREATE FUNCTION sales_later_settlement_guard() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
DECLARE source_payable bigint; source_paid bigint; source_expected bigint; original_paid numeric; later_net numeric; current_due numeric; last_ordinal bigint; initial_ordinal bigint;
BEGIN
 IF TG_OP<>'INSERT' THEN RAISE EXCEPTION 'Settlement history is immutable' USING ERRCODE='23514'; END IF;
 -- Candidate ordinary settlement only; correction requires its own verified entitlement.
 IF NEW.kind<>'RECORD' THEN RAISE EXCEPTION 'Settlement correction requires verified authority' USING ERRCODE='23514'; END IF;
 -- READ COMMITTED is the existing owner transaction isolation; do not accept a stale
 -- repeatable snapshot for new financial posting.
 IF current_setting('transaction_isolation')<>'read committed' THEN
  RAISE EXCEPTION 'Settlement requires current invoice facts' USING ERRCODE='23514';
 END IF;
 SELECT payable_minor,paid_minor,expected_finance_minor INTO source_payable,source_paid,source_expected
 FROM public.sales_document WHERE id=NEW.document_id AND branch_id=NEW.branch_id AND customer_id=NEW.customer_id AND assembly_state='COMPLETED' FOR UPDATE;
 IF NOT FOUND OR source_payable IS NULL OR source_paid IS NULL OR source_expected IS DISTINCT FROM 0::bigint THEN
  RAISE EXCEPTION 'Original invoice settlement requires review' USING ERRCODE='23514';
 END IF;
 SELECT COALESCE(sum(amount_minor::numeric),0),COALESCE(max(ordinal),0) INTO original_paid,initial_ordinal FROM public.sales_allocation WHERE sale_id=NEW.document_id;
 IF original_paid<>source_paid THEN RAISE EXCEPTION 'Original payment history requires review' USING ERRCODE='23514'; END IF;
 SELECT COALESCE(sum(CASE kind WHEN 'RECORD' THEN amount_minor::numeric ELSE -amount_minor::numeric END),0),COALESCE(max(ordinal),0)
 INTO later_net,last_ordinal FROM public.sales_later_settlement WHERE document_id=NEW.document_id;
 current_due:=source_payable::numeric-source_paid-source_expected-later_net;
 IF later_net<0 OR current_due<0 OR NEW.before_due_minor::numeric<>current_due OR NEW.amount_minor::numeric>current_due
    OR NEW.after_due_minor::numeric<>current_due-NEW.amount_minor
    OR NEW.ordinal::numeric<>greatest(last_ordinal,initial_ordinal)::numeric+1 THEN
  RAISE EXCEPTION 'Current outstanding balance or payment sequence changed' USING ERRCODE='23514';
 END IF;
 IF EXISTS(SELECT 1 FROM public.sales_allocation WHERE sale_id=NEW.document_id AND receipt_display=NEW.document_display) THEN
  RAISE EXCEPTION 'Receipt reference already exists' USING ERRCODE='23514';
 END IF;
 -- Server-owned posting date/time; do not accept caller backdating.
 NEW.recorded_at:=clock_timestamp();
 NEW.business_date:=(NEW.recorded_at AT TIME ZONE 'Asia/Kolkata')::date;
 RETURN NEW;
END $$;
CREATE TRIGGER sales_later_settlement_protect BEFORE INSERT OR UPDATE OR DELETE ON sales_later_settlement
 FOR EACH ROW EXECUTE FUNCTION sales_later_settlement_guard();
`);}
export async function down(){throw new Error('Settlement history requires approved non-destructive recovery.');}
