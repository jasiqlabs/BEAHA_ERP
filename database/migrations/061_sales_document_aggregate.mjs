// BE13 approved aggregate storage foundation; no posting route, privileges or legal policy activation.
export const config={transaction:true};
export async function up(knex){await knex.raw(String.raw`
CREATE TABLE sales_document (
 id uuid PRIMARY KEY,
 branch_id uuid NOT NULL,branch_type text NOT NULL DEFAULT 'BRANCH' CHECK(branch_type='BRANCH'),
 customer_id uuid NOT NULL REFERENCES customers_customer(id) ON DELETE RESTRICT,
 customer_snapshot jsonb NOT NULL CHECK(jsonb_typeof(customer_snapshot)='object' AND customer_snapshot<>'{}'::jsonb),
 registration_snapshot jsonb NOT NULL CHECK(jsonb_typeof(registration_snapshot)='object' AND registration_snapshot<>'{}'::jsonb),
 legal_scope_key varchar(160) NOT NULL,financial_year_key varchar(16) NOT NULL,
 classification text NOT NULL CHECK(classification IN ('GST','LAWFUL_NON_GST')),
 series_id uuid NOT NULL,series_key varchar(40) NOT NULL,number_counter bigint NOT NULL CHECK(number_counter>0),
 invoice_display varchar(120) NOT NULL CHECK(length(btrim(invoice_display))>0),
 business_date date NOT NULL,completed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 completed_by uuid NOT NULL REFERENCES identity_users(id) ON DELETE RESTRICT,
 policy_snapshot jsonb NOT NULL CHECK(jsonb_typeof(policy_snapshot)='object' AND policy_snapshot<>'{}'::jsonb),
 template_revision varchar(160) NOT NULL CHECK(length(btrim(template_revision))>0),
 gross_minor bigint NOT NULL CHECK(gross_minor>=0),
 discount_minor bigint NOT NULL CHECK(discount_minor>=0 AND discount_minor<=gross_minor),
 tax_minor bigint NOT NULL CHECK(tax_minor>=0 AND (classification='GST' OR tax_minor=0)),
 rounding_adjustment_minor bigint NOT NULL CHECK(rounding_adjustment_minor BETWEEN -50 AND 50),
 payable_minor bigint NOT NULL CHECK(payable_minor>=0 AND payable_minor%100=0),
 paid_minor bigint NOT NULL CHECK(paid_minor>=0 AND paid_minor<=payable_minor),
 assembly_state text NOT NULL CHECK(assembly_state IN ('ASSEMBLING','COMPLETED')),
 FOREIGN KEY(branch_id,branch_type) REFERENCES locations_location(id,type) ON DELETE RESTRICT,
 FOREIGN KEY(series_id,legal_scope_key,financial_year_key,classification) REFERENCES sales_series(id,legal_scope_key,financial_year_key,classification) ON DELETE RESTRICT,
 UNIQUE(legal_scope_key,financial_year_key,series_key,number_counter),
 UNIQUE(legal_scope_key,financial_year_key,invoice_display),
 UNIQUE(id,branch_id,completed_by),
 UNIQUE(id,classification)
);
CREATE INDEX sales_document_branch_date ON sales_document(branch_id,completed_at DESC,id);
CREATE INDEX sales_document_customer_date ON sales_document(customer_id,completed_at DESC,id);
CREATE TABLE sales_line (
 id uuid PRIMARY KEY,sale_id uuid NOT NULL,
 ordinal integer NOT NULL CHECK(ordinal BETWEEN 1 AND 100),
 sku_id uuid NOT NULL REFERENCES products_sku(id) ON DELETE RESTRICT,
 unit_id uuid NOT NULL REFERENCES products_unit(id) ON DELETE RESTRICT,
 entered_qty numeric(18,6) NOT NULL CHECK(entered_qty>0),
 base_qty numeric(18,6) NOT NULL CHECK(base_qty>0),
 conversion_numerator bigint NOT NULL CHECK(conversion_numerator>0),
 conversion_denominator bigint NOT NULL CHECK(conversion_denominator>0),
 unit_price_minor bigint NOT NULL CHECK(unit_price_minor>=0),
 product_snapshot jsonb NOT NULL CHECK(jsonb_typeof(product_snapshot)='object' AND product_snapshot<>'{}'::jsonb),
 rate_snapshot jsonb NOT NULL CHECK(jsonb_typeof(rate_snapshot)='object' AND rate_snapshot<>'{}'::jsonb),
 tax_snapshot jsonb NOT NULL CHECK(jsonb_typeof(tax_snapshot)='object' AND tax_snapshot<>'{}'::jsonb),
 discount_snapshot jsonb NOT NULL CHECK(jsonb_typeof(discount_snapshot)='object'),
 price_basis text NOT NULL CHECK(price_basis IN ('INCLUSIVE','EXCLUSIVE')),
 classification text NOT NULL CHECK(classification IN ('GST','LAWFUL_NON_GST')),
 pre_discount_minor bigint NOT NULL CHECK(pre_discount_minor>=0),
 item_discount_minor bigint NOT NULL CHECK(item_discount_minor>=0),
 bill_discount_minor bigint NOT NULL CHECK(bill_discount_minor>=0),
 post_tax_discount_minor bigint NOT NULL CHECK(post_tax_discount_minor>=0),
 taxable_minor bigint NOT NULL CHECK(taxable_minor>=0),
 cgst_minor bigint NOT NULL CHECK(cgst_minor>=0),
 sgst_minor bigint NOT NULL CHECK(sgst_minor>=0),
 igst_minor bigint NOT NULL CHECK(igst_minor>=0),
 tax_total_minor bigint NOT NULL CHECK(tax_total_minor>=0),
 line_payable_minor bigint NOT NULL CHECK(line_payable_minor>=0),
 FOREIGN KEY(sale_id,classification) REFERENCES sales_document(id,classification) ON DELETE RESTRICT,
 UNIQUE(sale_id,ordinal),UNIQUE(sale_id,id,sku_id),
 CHECK(entered_qty*conversion_numerator=base_qty*conversion_denominator),
 CHECK(item_discount_minor::numeric+bill_discount_minor<=pre_discount_minor),
 CHECK(post_tax_discount_minor::numeric<=item_discount_minor::numeric+bill_discount_minor),
 CHECK(cgst_minor::numeric+sgst_minor+igst_minor=tax_total_minor),
 CHECK(classification='GST' OR tax_total_minor=0),
 CHECK(igst_minor=0 OR (cgst_minor=0 AND sgst_minor=0)),
 CHECK(taxable_minor::numeric+tax_total_minor-post_tax_discount_minor=line_payable_minor),
 CHECK(CASE WHEN price_basis='INCLUSIVE' THEN pre_discount_minor::numeric-item_discount_minor-bill_discount_minor=line_payable_minor
 ELSE pre_discount_minor::numeric-item_discount_minor-bill_discount_minor+post_tax_discount_minor=taxable_minor END)
);
CREATE TABLE sales_line_unit (
 sale_id uuid NOT NULL,line_id uuid NOT NULL,sku_id uuid NOT NULL,unit_id uuid NOT NULL,
 PRIMARY KEY(sale_id,unit_id),
 FOREIGN KEY(sale_id,line_id,sku_id) REFERENCES sales_line(sale_id,id,sku_id) ON DELETE RESTRICT,
 FOREIGN KEY(unit_id,sku_id) REFERENCES inventory_unit(id,sku_id) ON DELETE RESTRICT
);
CREATE INDEX sales_line_unit_history ON sales_line_unit(unit_id,sale_id);
CREATE TABLE sales_allocation (
 id uuid PRIMARY KEY,sale_id uuid NOT NULL REFERENCES sales_document(id) ON DELETE RESTRICT,
 ordinal integer NOT NULL CHECK(ordinal BETWEEN 1 AND 20),
 mode text NOT NULL CHECK(mode IN ('CASH','UPI','CARD','WALLET')),
 amount_minor bigint NOT NULL CHECK(amount_minor>0),
 reference_display varchar(120) CHECK(reference_display IS NULL OR length(btrim(reference_display))>0),
 receipt_display varchar(120) NOT NULL CHECK(length(btrim(receipt_display))>0),
 receipt_template_revision varchar(160) NOT NULL CHECK(length(btrim(receipt_template_revision))>0),
 recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 UNIQUE(sale_id,ordinal),UNIQUE(sale_id,receipt_display),
 CHECK(mode<>'WALLET' OR reference_display IS NULL)
);
CREATE UNIQUE INDEX sales_allocation_one_wallet ON sales_allocation(sale_id) WHERE mode='WALLET';
CREATE TABLE sales_operation (
 actor_id uuid NOT NULL,action_key text NOT NULL CHECK(action_key='sales.pos.complete'),
 request_key uuid NOT NULL,branch_id uuid NOT NULL,sale_id uuid NOT NULL UNIQUE,
 digest bytea NOT NULL CHECK(octet_length(digest)=32),
 completed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(actor_id,action_key,request_key),
 FOREIGN KEY(sale_id,branch_id,actor_id) REFERENCES sales_document(id,branch_id,completed_by) ON DELETE RESTRICT
);
CREATE TABLE sales_audit (
 id uuid PRIMARY KEY,actor_id uuid NOT NULL,action_key text NOT NULL,request_key uuid NOT NULL,
 safe_changes jsonb NOT NULL CHECK(jsonb_typeof(safe_changes)='object'),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 UNIQUE(actor_id,action_key,request_key),
 FOREIGN KEY(actor_id,action_key,request_key) REFERENCES sales_operation(actor_id,action_key,request_key) ON DELETE RESTRICT
);
CREATE FUNCTION sales_document_guard() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Posted sales cannot be deleted' USING ERRCODE='23514'; END IF;
 IF TG_OP='INSERT' THEN
  IF NEW.assembly_state<>'ASSEMBLING' THEN RAISE EXCEPTION 'Sale must be assembled atomically' USING ERRCODE='23514'; END IF;
  -- Counter allocation precedes insertion, in the same transaction. The
  -- existing series trigger forbids skips/rewinds; the deferred counter
  -- trigger below prevents counter-only commits.
  IF NOT EXISTS(SELECT FROM sales_series s WHERE s.id=NEW.series_id
    AND s.legal_scope_key=NEW.legal_scope_key AND s.financial_year_key=NEW.financial_year_key
    AND s.classification=NEW.classification AND s.series_key=NEW.series_key
    AND s.next_number::numeric=NEW.number_counter::numeric+1 AND s.active)
  THEN RAISE EXCEPTION 'Sale number was not allocated from the current series' USING ERRCODE='23514'; END IF;
  RETURN NEW;
 END IF;
 IF OLD.assembly_state<>'ASSEMBLING' OR NEW.assembly_state<>'COMPLETED'
  OR to_jsonb(NEW)-'assembly_state' IS DISTINCT FROM to_jsonb(OLD)-'assembly_state'
 THEN RAISE EXCEPTION 'Sale snapshot is immutable' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER sales_document_protect BEFORE INSERT OR UPDATE OR DELETE ON sales_document FOR EACH ROW EXECUTE FUNCTION sales_document_guard();
CREATE FUNCTION sales_child_guard() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
DECLARE parent_state text;parent_id uuid;
BEGIN
 IF TG_OP<>'INSERT' THEN RAISE EXCEPTION 'Sale child facts are immutable' USING ERRCODE='23514'; END IF;
 parent_id:=NEW.sale_id;
 SELECT assembly_state INTO parent_state FROM sales_document WHERE id=parent_id FOR UPDATE;
 IF parent_state IS DISTINCT FROM 'ASSEMBLING' THEN RAISE EXCEPTION 'Sale is not open for assembly' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER sales_line_protect BEFORE INSERT OR UPDATE OR DELETE ON sales_line FOR EACH ROW EXECUTE FUNCTION sales_child_guard();
CREATE TRIGGER sales_unit_protect BEFORE INSERT OR UPDATE OR DELETE ON sales_line_unit FOR EACH ROW EXECUTE FUNCTION sales_child_guard();
CREATE TRIGGER sales_allocation_protect BEFORE INSERT OR UPDATE OR DELETE ON sales_allocation FOR EACH ROW EXECUTE FUNCTION sales_child_guard();
CREATE TRIGGER sales_operation_protect BEFORE UPDATE OR DELETE ON sales_operation FOR EACH ROW EXECUTE FUNCTION sales_billing_immutable();
CREATE TRIGGER sales_audit_protect BEFORE UPDATE OR DELETE ON sales_audit FOR EACH ROW EXECUTE FUNCTION sales_billing_immutable();
CREATE FUNCTION sales_document_reconcile() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
DECLARE h sales_document; n bigint; gross numeric; discount numeric; tax numeric; payable numeric; paid numeric;
BEGIN
 SELECT * INTO h FROM sales_document WHERE id=NEW.id;
 IF h.assembly_state IS DISTINCT FROM 'COMPLETED' THEN RAISE EXCEPTION 'Incomplete sale cannot commit' USING ERRCODE='23514'; END IF;
 SELECT count(*),sum(pre_discount_minor::numeric),sum(item_discount_minor::numeric+bill_discount_minor),sum(tax_total_minor::numeric),sum(line_payable_minor::numeric)
 INTO n,gross,discount,tax,payable FROM sales_line WHERE sale_id=h.id;
 SELECT coalesce(sum(amount_minor::numeric),0) INTO paid FROM sales_allocation WHERE sale_id=h.id;
 IF n<1 OR gross IS DISTINCT FROM h.gross_minor::numeric OR discount IS DISTINCT FROM h.discount_minor::numeric
 OR tax IS DISTINCT FROM h.tax_minor::numeric OR payable+h.rounding_adjustment_minor IS DISTINCT FROM h.payable_minor::numeric OR paid IS DISTINCT FROM h.paid_minor::numeric
 THEN RAISE EXCEPTION 'Sale lines and receipts do not reconcile' USING ERRCODE='23514'; END IF;
 IF NOT EXISTS(SELECT FROM sales_operation o JOIN sales_audit a USING(actor_id,action_key,request_key)
  WHERE o.sale_id=h.id AND o.branch_id=h.branch_id AND o.actor_id=h.completed_by)
 THEN RAISE EXCEPTION 'Sale operation and audit evidence required' USING ERRCODE='23514'; END IF;
 IF NOT EXISTS(SELECT FROM sales_series s JOIN sales_series_binding b ON b.series_id=s.id AND b.legal_scope_key=s.legal_scope_key AND b.financial_year_key=s.financial_year_key AND b.classification=s.classification
 JOIN sales_verified_series_policy p ON p.policy_ref=s.approved_document_policy_ref AND p.active
 JOIN locations_registration r ON r.id=p.registration_id AND r.active AND r.version=p.registration_version
 JOIN locations_location l ON l.id=b.location_id AND l.active AND l.registration_id=r.id
 WHERE s.id=h.series_id AND s.active AND b.location_id=h.branch_id AND s.series_key=h.series_key AND s.next_number>h.number_counter AND p.template_revision=h.template_revision)
 THEN RAISE EXCEPTION 'Current verified numbering evidence required' USING ERRCODE='23514'; END IF;
 RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER sales_document_reconciled AFTER INSERT OR UPDATE ON sales_document DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION sales_document_reconcile();
CREATE FUNCTION sales_counter_reconcile() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
 IF NEW.next_number IS DISTINCT FROM OLD.next_number AND NOT EXISTS(
 SELECT FROM sales_document WHERE series_id=NEW.id AND number_counter=OLD.next_number AND assembly_state='COMPLETED')
 THEN RAISE EXCEPTION 'Invoice number requires committed sale aggregate' USING ERRCODE='23514'; END IF;
 RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER sales_counter_reconciled AFTER UPDATE ON sales_series DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION sales_counter_reconcile();
`);}
export async function down(){throw new Error('Sales aggregate rollback requires approved recovery.');}
