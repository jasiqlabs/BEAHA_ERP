// BE16 US001 eligibility schema foundation; US002 posting/settlement guards and actual policy remain separate.
export const config={transaction:true};
export async function up(knex){await knex.raw(String.raw`
-- BE16 US001: read-only eligibility persistence foundation. No posting grants or action registration.
-- The completed sale owner retains immutable source facts; exact composite lineage is enforced here.
ALTER TABLE sales_line ADD CONSTRAINT sales_line_return_source_key UNIQUE(sale_id,id);
ALTER TABLE sales_line_unit ADD CONSTRAINT sales_line_unit_return_source_key UNIQUE(sale_id,line_id,unit_id);
CREATE TABLE sales_returns_document (
 id uuid PRIMARY KEY,
 number bigint GENERATED ALWAYS AS IDENTITY UNIQUE CHECK(number>0),
 original_sale_id uuid NOT NULL REFERENCES sales_document(id) ON DELETE RESTRICT,
 branch_id uuid NOT NULL,branch_type text NOT NULL DEFAULT 'BRANCH' CHECK(branch_type='BRANCH'),
 customer_id uuid NOT NULL REFERENCES customers_customer(id) ON DELETE RESTRICT,
 original_invoice_snapshot jsonb NOT NULL CHECK(jsonb_typeof(original_invoice_snapshot)='object' AND original_invoice_snapshot<>'{}'::jsonb),
 reason varchar(500) NOT NULL CHECK(length(btrim(reason))>0),
 business_date date NOT NULL,posted_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 posted_by uuid NOT NULL REFERENCES identity_users(id) ON DELETE RESTRICT,
 approved_return_policy_snapshot jsonb NOT NULL CHECK(jsonb_typeof(approved_return_policy_snapshot)='object' AND approved_return_policy_snapshot<>'{}'::jsonb),
 total_minor bigint NOT NULL CHECK(total_minor>=0),
 refund_minor bigint NOT NULL CHECK(refund_minor>=0),
 credit_minor bigint NOT NULL CHECK(credit_minor>=0),
 template_revision varchar(160) CHECK(template_revision IS NULL OR length(btrim(template_revision))>0),
 FOREIGN KEY(branch_id,branch_type) REFERENCES locations_location(id,type) ON DELETE RESTRICT,
 UNIQUE(id,original_sale_id),UNIQUE(id,branch_id),
 CHECK(refund_minor::numeric+credit_minor<=total_minor)
);
CREATE INDEX sales_returns_original_date ON sales_returns_document(original_sale_id,posted_at DESC,id);
CREATE INDEX sales_returns_branch_date ON sales_returns_document(branch_id,business_date DESC,id);
CREATE TABLE sales_returns_line (
 id uuid PRIMARY KEY,return_id uuid NOT NULL,original_sale_id uuid NOT NULL,source_sale_line_id uuid NOT NULL,
 ordinal integer NOT NULL CHECK(ordinal BETWEEN 1 AND 500),
 base_qty numeric(18,6) NOT NULL CHECK(base_qty>0),
 unit_id uuid REFERENCES inventory_unit(id) ON DELETE RESTRICT,
 condition text NOT NULL CHECK(condition IN ('RESALABLE','NON_RESALABLE','NOT_APPLICABLE')),
 original_line_snapshot jsonb NOT NULL CHECK(jsonb_typeof(original_line_snapshot)='object' AND original_line_snapshot<>'{}'::jsonb),
 allocated_taxable_minor bigint NOT NULL CHECK(allocated_taxable_minor>=0),
 allocated_discount_minor bigint NOT NULL CHECK(allocated_discount_minor>=0),
 allocated_post_tax_discount_minor bigint NOT NULL CHECK(allocated_post_tax_discount_minor>=0 AND allocated_post_tax_discount_minor<=allocated_discount_minor),
 allocated_cgst_minor bigint NOT NULL CHECK(allocated_cgst_minor>=0),
 allocated_sgst_minor bigint NOT NULL CHECK(allocated_sgst_minor>=0),
 allocated_igst_minor bigint NOT NULL CHECK(allocated_igst_minor>=0),
 allocated_total_minor bigint NOT NULL CHECK(allocated_total_minor>=0),
 FOREIGN KEY(return_id,original_sale_id) REFERENCES sales_returns_document(id,original_sale_id) ON DELETE RESTRICT,
 FOREIGN KEY(original_sale_id,source_sale_line_id) REFERENCES sales_line(sale_id,id) ON DELETE RESTRICT,
 FOREIGN KEY(original_sale_id,source_sale_line_id,unit_id) REFERENCES sales_line_unit(sale_id,line_id,unit_id) ON DELETE RESTRICT,
 UNIQUE(return_id,ordinal),
 CHECK(unit_id IS NULL OR (base_qty=1 AND condition<>'NOT_APPLICABLE')),
 CHECK(allocated_igst_minor=0 OR (allocated_cgst_minor=0 AND allocated_sgst_minor=0))
);
CREATE UNIQUE INDEX sales_returns_original_physical_once ON sales_returns_line(source_sale_line_id,unit_id) WHERE unit_id IS NOT NULL;
CREATE INDEX sales_returns_line_source ON sales_returns_line(original_sale_id,source_sale_line_id);
CREATE FUNCTION sales_returns_immutable() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN RAISE EXCEPTION 'Posted return records must be retained' USING ERRCODE='23514'; END $$;
CREATE TRIGGER sales_returns_document_immutable BEFORE UPDATE OR DELETE ON sales_returns_document FOR EACH ROW EXECUTE FUNCTION sales_returns_immutable();
CREATE TRIGGER sales_returns_line_immutable BEFORE UPDATE OR DELETE ON sales_returns_line FOR EACH ROW EXECUTE FUNCTION sales_returns_immutable();
`);}
export async function down(){throw new Error('Sales return recovery requires approved forward fix or restore.');}
