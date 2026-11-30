// BE17 US001 immutable eligibility history; no posting authority.
export const config={transaction:true};
export async function up(knex){await knex.raw(String.raw`
-- BE17 eligibility only; posting and financial authority remain separate.
ALTER TABLE purchases_document ADD CONSTRAINT purchases_document_return_source_key UNIQUE(id,location_id,supplier_id);
ALTER TABLE purchases_line ADD CONSTRAINT purchases_line_return_source_key UNIQUE(document_id,id);
CREATE TABLE purchase_returns_document (
 id uuid PRIMARY KEY,
 number bigint GENERATED ALWAYS AS IDENTITY UNIQUE CHECK(number>0),
 original_purchase_id uuid NOT NULL,
 location_id uuid NOT NULL REFERENCES locations_location(id) ON DELETE RESTRICT,
 supplier_id uuid NOT NULL REFERENCES purchases_supplier(id) ON DELETE RESTRICT,
 original_invoice_snapshot jsonb NOT NULL CHECK(jsonb_typeof(original_invoice_snapshot)='object' AND original_invoice_snapshot<>'{}'::jsonb),
 reason varchar(500) NOT NULL CHECK(length(btrim(reason))>0),
 business_date date NOT NULL,posted_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 posted_by uuid NOT NULL REFERENCES identity_users(id) ON DELETE RESTRICT,
 approved_return_policy_snapshot jsonb NOT NULL CHECK(jsonb_typeof(approved_return_policy_snapshot)='object' AND approved_return_policy_snapshot<>'{}'::jsonb),
 total_minor bigint NOT NULL CHECK(total_minor>=0),
 refund_minor bigint NOT NULL CHECK(refund_minor>=0),
 credit_minor bigint NOT NULL CHECK(credit_minor>=0),
 FOREIGN KEY(original_purchase_id,location_id,supplier_id) REFERENCES purchases_document(id,location_id,supplier_id) ON DELETE RESTRICT,
 UNIQUE(id,original_purchase_id),
 CHECK(refund_minor::numeric+credit_minor<=total_minor)
);
CREATE INDEX purchase_returns_original_date ON purchase_returns_document(original_purchase_id,posted_at DESC,id);
CREATE INDEX purchase_returns_location_date ON purchase_returns_document(location_id,business_date DESC,id);
CREATE TABLE purchase_returns_line (
 id uuid PRIMARY KEY,return_id uuid NOT NULL,original_purchase_id uuid NOT NULL,source_purchase_line_id uuid NOT NULL,
 ordinal integer NOT NULL CHECK(ordinal BETWEEN 1 AND 600),
 base_qty numeric(18,6) NOT NULL CHECK(base_qty>0),
 unit_id uuid REFERENCES inventory_unit(id) ON DELETE RESTRICT,
 original_line_snapshot jsonb NOT NULL CHECK(jsonb_typeof(original_line_snapshot)='object' AND original_line_snapshot<>'{}'::jsonb),
 allocated_gross_minor bigint NOT NULL CHECK(allocated_gross_minor>=0),
 allocated_discount_minor bigint NOT NULL CHECK(allocated_discount_minor>=0),
 allocated_taxable_minor bigint NOT NULL CHECK(allocated_taxable_minor>=0),
 allocated_tax_minor bigint NOT NULL CHECK(allocated_tax_minor>=0),
 allocated_tax_components jsonb NOT NULL CHECK(jsonb_typeof(allocated_tax_components)='array'),
 allocated_total_minor bigint NOT NULL CHECK(allocated_total_minor>=0),
 FOREIGN KEY(return_id,original_purchase_id) REFERENCES purchase_returns_document(id,original_purchase_id) ON DELETE RESTRICT,
 FOREIGN KEY(original_purchase_id,source_purchase_line_id) REFERENCES purchases_line(document_id,id) ON DELETE RESTRICT,
 FOREIGN KEY(source_purchase_line_id,unit_id) REFERENCES purchases_acquisition(line_id,unit_id) ON DELETE RESTRICT,
 UNIQUE(return_id,ordinal),
 CHECK(unit_id IS NULL OR base_qty=1),
 CHECK(allocated_taxable_minor::numeric+allocated_tax_minor=allocated_total_minor)
);
CREATE UNIQUE INDEX purchase_returns_original_physical_once ON purchase_returns_line(source_purchase_line_id,unit_id) WHERE unit_id IS NOT NULL;
CREATE INDEX purchase_returns_line_source ON purchase_returns_line(original_purchase_id,source_purchase_line_id);
CREATE FUNCTION purchase_returns_immutable() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN RAISE EXCEPTION 'Posted purchase return records must be retained' USING ERRCODE='23514'; END $$;
CREATE TRIGGER purchase_returns_document_immutable BEFORE UPDATE OR DELETE ON purchase_returns_document FOR EACH ROW EXECUTE FUNCTION purchase_returns_immutable();
CREATE TRIGGER purchase_returns_line_immutable BEFORE UPDATE OR DELETE ON purchase_returns_line FOR EACH ROW EXECUTE FUNCTION purchase_returns_immutable();
`);}
export async function down(){throw new Error('Purchase return recovery requires approved forward fix or restore.');}
