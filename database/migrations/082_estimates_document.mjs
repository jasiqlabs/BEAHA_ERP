// BE15 estimate aggregate, separate nonstatutory number. No grants or posting route in this migration.
export const config={transaction:true};
export async function up(knex){await knex.raw(String.raw`
CREATE TABLE estimates_document (
 id uuid PRIMARY KEY,number bigint GENERATED ALWAYS AS IDENTITY UNIQUE CHECK(number>0),
 branch_id uuid NOT NULL,branch_type text NOT NULL DEFAULT 'BRANCH' CHECK(branch_type='BRANCH'),
 customer_id uuid NOT NULL REFERENCES customers_customer(id) ON DELETE RESTRICT,
 customer_snapshot jsonb NOT NULL CHECK(jsonb_typeof(customer_snapshot)='object' AND customer_snapshot<>'{}'::jsonb),
 branch_snapshot jsonb NOT NULL CHECK(jsonb_typeof(branch_snapshot)='object' AND branch_snapshot<>'{}'::jsonb),
 estimate_date date NOT NULL,notes varchar(1000),state text NOT NULL CHECK(state IN ('OPEN','CONVERTED')),
 version bigint NOT NULL CHECK(version>0),
 price_policy_snapshot jsonb NOT NULL CHECK(jsonb_typeof(price_policy_snapshot)='object' AND price_policy_snapshot<>'{}'::jsonb),
 classification text NOT NULL CHECK(classification IN ('GST','LAWFUL_NON_GST')),
 gross_minor bigint NOT NULL CHECK(gross_minor>=0),discount_minor bigint NOT NULL CHECK(discount_minor>=0 AND discount_minor<=gross_minor),
 tax_minor bigint NOT NULL CHECK(tax_minor>=0 AND (classification='GST' OR tax_minor=0)),
 rounding_minor bigint NOT NULL CHECK(rounding_minor BETWEEN -50 AND 50),total_minor bigint NOT NULL CHECK(total_minor>=0 AND total_minor%100=0),
 template_revision varchar(160) NOT NULL CHECK(length(btrim(template_revision))>0),
 completed_sale_ref uuid UNIQUE REFERENCES sales_document(id) ON DELETE RESTRICT,converted_at timestamptz,
 created_by uuid NOT NULL REFERENCES identity_users(id) ON DELETE RESTRICT,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 FOREIGN KEY(branch_id,branch_type) REFERENCES locations_location(id,type) ON DELETE RESTRICT,
 UNIQUE(id,branch_id),UNIQUE(id,classification),
 CHECK((state='OPEN' AND completed_sale_ref IS NULL AND converted_at IS NULL) OR (state='CONVERTED' AND completed_sale_ref IS NOT NULL AND converted_at IS NOT NULL))
);
CREATE INDEX estimates_branch_date ON estimates_document(branch_id,estimate_date DESC,id);
CREATE INDEX estimates_branch_state_date ON estimates_document(branch_id,state,estimate_date DESC,id);
CREATE INDEX estimates_customer_date ON estimates_document(customer_id,estimate_date DESC,id);
CREATE TABLE estimates_line (
 id uuid PRIMARY KEY,estimate_id uuid NOT NULL,revision bigint NOT NULL CHECK(revision>0),
 ordinal integer NOT NULL CHECK(ordinal BETWEEN 1 AND 100),
 sku_id uuid NOT NULL REFERENCES products_sku(id) ON DELETE RESTRICT,unit_id uuid NOT NULL REFERENCES products_unit(id) ON DELETE RESTRICT,
 qty numeric(18,6) NOT NULL CHECK(qty>0),base_qty numeric(18,6) NOT NULL CHECK(base_qty>0),
 conversion_numerator bigint NOT NULL CHECK(conversion_numerator>0),conversion_denominator bigint NOT NULL CHECK(conversion_denominator>0),
 unit_price_minor bigint NOT NULL CHECK(unit_price_minor>=0),
 product_snapshot jsonb NOT NULL CHECK(jsonb_typeof(product_snapshot)='object' AND product_snapshot<>'{}'::jsonb),
 rate_snapshot jsonb NOT NULL CHECK(jsonb_typeof(rate_snapshot)='object' AND rate_snapshot<>'{}'::jsonb),
 tax_snapshot jsonb NOT NULL CHECK(jsonb_typeof(tax_snapshot)='object' AND tax_snapshot<>'{}'::jsonb),
 discount_snapshot jsonb NOT NULL CHECK(jsonb_typeof(discount_snapshot)='object'),
 price_basis text NOT NULL CHECK(price_basis IN ('INCLUSIVE','EXCLUSIVE')),classification text NOT NULL CHECK(classification IN ('GST','LAWFUL_NON_GST')),
 gross_minor bigint NOT NULL CHECK(gross_minor>=0),item_discount_minor bigint NOT NULL CHECK(item_discount_minor>=0),bill_discount_minor bigint NOT NULL CHECK(bill_discount_minor>=0),
 post_tax_discount_minor bigint NOT NULL CHECK(post_tax_discount_minor>=0),taxable_minor bigint NOT NULL CHECK(taxable_minor>=0),
 cgst_minor bigint NOT NULL CHECK(cgst_minor>=0),sgst_minor bigint NOT NULL CHECK(sgst_minor>=0),igst_minor bigint NOT NULL CHECK(igst_minor>=0),
 tax_minor bigint NOT NULL CHECK(tax_minor>=0),line_total_minor bigint NOT NULL CHECK(line_total_minor>=0),
 FOREIGN KEY(estimate_id,classification) REFERENCES estimates_document(id,classification) ON DELETE RESTRICT DEFERRABLE INITIALLY DEFERRED,
 UNIQUE(estimate_id,ordinal),CHECK(qty*conversion_numerator=base_qty*conversion_denominator),
 CHECK(item_discount_minor::numeric+bill_discount_minor<=gross_minor),CHECK(post_tax_discount_minor::numeric<=item_discount_minor::numeric+bill_discount_minor),
 CHECK(cgst_minor::numeric+sgst_minor+igst_minor=tax_minor),CHECK(classification='GST' OR tax_minor=0),CHECK(igst_minor=0 OR (cgst_minor=0 AND sgst_minor=0)),
 CHECK(taxable_minor::numeric+tax_minor-post_tax_discount_minor=line_total_minor),
 CHECK(CASE WHEN price_basis='INCLUSIVE' THEN gross_minor::numeric-item_discount_minor-bill_discount_minor=line_total_minor ELSE gross_minor::numeric-item_discount_minor-bill_discount_minor+post_tax_discount_minor=taxable_minor END)
);
CREATE TABLE estimates_operation (
 actor_id uuid NOT NULL REFERENCES identity_users(id) ON DELETE RESTRICT,
 action_key text NOT NULL CHECK(action_key IN ('estimates.create','estimates.edit','estimates.convert')),
 request_key uuid NOT NULL,branch_id uuid NOT NULL,result_ref uuid NOT NULL,result_version bigint NOT NULL CHECK(result_version>0),
 digest bytea NOT NULL CHECK(octet_length(digest)=32),completed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(actor_id,action_key,request_key),UNIQUE(result_ref,result_version),
 FOREIGN KEY(result_ref,branch_id) REFERENCES estimates_document(id,branch_id) ON DELETE RESTRICT
);
CREATE TABLE estimates_audit (
 id uuid PRIMARY KEY,actor_id uuid NOT NULL,action_key text NOT NULL,request_key uuid NOT NULL,
 safe_changes jsonb NOT NULL CHECK(jsonb_typeof(safe_changes)='object'),created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 UNIQUE(actor_id,action_key,request_key),FOREIGN KEY(actor_id,action_key,request_key) REFERENCES estimates_operation(actor_id,action_key,request_key) ON DELETE RESTRICT
);
CREATE FUNCTION estimates_document_guard() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Estimate records cannot be deleted' USING ERRCODE='23514'; END IF;
 IF TG_OP='INSERT' THEN
  IF NEW.state<>'OPEN' OR NEW.version<>1 THEN RAISE EXCEPTION 'Estimate must begin open at revision one' USING ERRCODE='23514'; END IF;
  RETURN NEW;
 END IF;
 IF OLD.state<>'OPEN' OR NEW.version::numeric<>OLD.version::numeric+1 OR (NEW.id,NEW.number,NEW.branch_id,NEW.branch_type,NEW.created_by,NEW.created_at) IS DISTINCT FROM (OLD.id,OLD.number,OLD.branch_id,OLD.branch_type,OLD.created_by,OLD.created_at) THEN
  RAISE EXCEPTION 'Estimate identity or revision is not editable' USING ERRCODE='23514';
 END IF;
 IF NEW.state='CONVERTED' THEN
  IF (to_jsonb(NEW)-ARRAY['state','version','completed_sale_ref','converted_at','updated_at']) IS DISTINCT FROM (to_jsonb(OLD)-ARRAY['state','version','completed_sale_ref','converted_at','updated_at']) OR NOT EXISTS(SELECT 1 FROM public.sales_document s WHERE s.id=NEW.completed_sale_ref AND s.branch_id=OLD.branch_id AND s.customer_id=OLD.customer_id AND s.assembly_state='COMPLETED') THEN
   RAISE EXCEPTION 'Conversion requires the original estimate and its completed sale' USING ERRCODE='23514';
  END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER estimates_document_protect BEFORE INSERT OR UPDATE OR DELETE ON estimates_document FOR EACH ROW EXECUTE FUNCTION estimates_document_guard();
CREATE FUNCTION estimates_line_guard() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
DECLARE parent_state text;parent_version bigint;parent_id uuid;
BEGIN
 IF TG_OP='UPDATE' THEN RAISE EXCEPTION 'Replace estimate lines in a new revision' USING ERRCODE='23514'; END IF;
 parent_id:=CASE WHEN TG_OP='DELETE' THEN OLD.estimate_id ELSE NEW.estimate_id END;
 SELECT state,version INTO parent_state,parent_version FROM public.estimates_document WHERE id=parent_id FOR UPDATE;
 IF parent_state IS DISTINCT FROM 'OPEN' THEN RAISE EXCEPTION 'Estimate is not open' USING ERRCODE='23514'; END IF;
 IF TG_OP='DELETE' THEN
  IF OLD.revision::numeric<>parent_version::numeric-1 THEN RAISE EXCEPTION 'Advance the estimate revision before replacing lines' USING ERRCODE='23514'; END IF;
  RETURN OLD;
 END IF;
 IF NEW.revision<>parent_version OR EXISTS(SELECT 1 FROM public.estimates_operation WHERE result_ref=parent_id AND result_version=parent_version) THEN RAISE EXCEPTION 'Estimate revision is already recorded' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER estimates_line_protect BEFORE INSERT OR UPDATE OR DELETE ON estimates_line FOR EACH ROW EXECUTE FUNCTION estimates_line_guard();
CREATE FUNCTION estimates_operation_guard() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
DECLARE h public.estimates_document%ROWTYPE;
BEGIN
 IF TG_OP<>'INSERT' THEN RAISE EXCEPTION 'Estimate operations are immutable' USING ERRCODE='23514'; END IF;
 SELECT * INTO h FROM public.estimates_document WHERE id=NEW.result_ref FOR UPDATE;
 IF NOT FOUND OR h.branch_id<>NEW.branch_id OR h.version<>NEW.result_version OR (NEW.action_key='estimates.create' AND (h.version<>1 OR h.state<>'OPEN' OR NEW.actor_id<>h.created_by)) OR (NEW.action_key='estimates.edit' AND (h.version<=1 OR h.state<>'OPEN')) OR (NEW.action_key='estimates.convert' AND (h.version<=1 OR h.state<>'CONVERTED')) THEN
  RAISE EXCEPTION 'Estimate operation does not match its current revision' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER estimates_operation_protect BEFORE INSERT OR UPDATE OR DELETE ON estimates_operation FOR EACH ROW EXECUTE FUNCTION estimates_operation_guard();
CREATE FUNCTION estimates_audit_guard() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
 IF TG_OP<>'INSERT' THEN RAISE EXCEPTION 'Estimate audit is immutable' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER estimates_audit_protect BEFORE UPDATE OR DELETE ON estimates_audit FOR EACH ROW EXECUTE FUNCTION estimates_audit_guard();
CREATE FUNCTION estimates_reconcile() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE h public.estimates_document%ROWTYPE;parent_id uuid;expected_revision bigint;n bigint;bad_revision bigint;gross numeric;discount numeric;tax numeric;payable numeric;
BEGIN
 IF TG_TABLE_NAME='estimates_document' THEN parent_id:=NEW.id; ELSE parent_id:=CASE WHEN TG_OP='DELETE' THEN OLD.estimate_id ELSE NEW.estimate_id END; END IF;
 SELECT * INTO h FROM public.estimates_document WHERE id=parent_id;
 expected_revision:=CASE WHEN h.state='CONVERTED' THEN h.version-1 ELSE h.version END;
 SELECT count(*),count(*) FILTER(WHERE revision<>expected_revision),sum(gross_minor::numeric),sum(item_discount_minor::numeric+bill_discount_minor),sum(tax_minor::numeric),sum(line_total_minor::numeric)
 INTO n,bad_revision,gross,discount,tax,payable FROM public.estimates_line WHERE estimate_id=parent_id;
 IF n<1 OR n>100 OR bad_revision<>0 OR gross IS DISTINCT FROM h.gross_minor::numeric OR discount IS DISTINCT FROM h.discount_minor::numeric OR tax IS DISTINCT FROM h.tax_minor::numeric OR payable+h.rounding_minor IS DISTINCT FROM h.total_minor::numeric THEN
  RAISE EXCEPTION 'Estimate totals or revision do not reconcile' USING ERRCODE='23514';
 END IF;
 IF NOT EXISTS(SELECT 1 FROM public.estimates_operation o JOIN public.estimates_audit a ON (a.actor_id,a.action_key,a.request_key)=(o.actor_id,o.action_key,o.request_key) WHERE o.result_ref=h.id AND o.result_version=h.version) THEN
  RAISE EXCEPTION 'Estimate operation and audit are required' USING ERRCODE='23514';
 END IF;
 RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER estimates_header_reconcile AFTER INSERT OR UPDATE ON estimates_document DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION estimates_reconcile();
CREATE CONSTRAINT TRIGGER estimates_line_reconcile AFTER INSERT OR DELETE ON estimates_line DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION estimates_reconcile();
REVOKE ALL ON estimates_document,estimates_line,estimates_operation,estimates_audit FROM PUBLIC;
REVOKE ALL ON SEQUENCE estimates_document_number_seq FROM PUBLIC;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='beaha_app') THEN EXECUTE 'REVOKE ALL ON estimates_document,estimates_line,estimates_operation,estimates_audit FROM beaha_app; REVOKE ALL ON SEQUENCE estimates_document_number_seq FROM beaha_app;'; END IF; END $$;
REVOKE ALL ON FUNCTION estimates_document_guard(),estimates_line_guard(),estimates_operation_guard(),estimates_audit_guard(),estimates_reconcile() FROM PUBLIC;
`);}
export async function down(){throw new Error('Estimate history recovery requires approved forward fix or restore.');}
