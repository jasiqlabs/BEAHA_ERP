// Finance allocation receipt is separate from actual collected payment.
export const config={transaction:true};
export async function up(knex){await knex.raw(String.raw`
ALTER TABLE sales_document ADD COLUMN finance_receipt_ref uuid UNIQUE, ADD COLUMN finance_receipt_display varchar(120), ADD COLUMN finance_receipt_template_revision varchar(160);
ALTER TABLE sales_document ADD CONSTRAINT sales_finance_receipt_presence CHECK(
 (expected_finance_minor=0 AND finance_receipt_ref IS NULL AND finance_receipt_display IS NULL AND finance_receipt_template_revision IS NULL) OR
 (expected_finance_minor>0 AND finance_receipt_ref IS NOT NULL AND finance_receipt_display IS NOT NULL AND length(btrim(finance_receipt_display))>0 AND finance_receipt_template_revision IS NOT NULL AND length(btrim(finance_receipt_template_revision))>0));
ALTER FUNCTION finance_do_use_guard() SECURITY DEFINER;
REVOKE ALL ON FUNCTION finance_do_use_guard() FROM PUBLIC;
CREATE FUNCTION sales_finance_receipt_reconcile() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
 IF EXISTS(SELECT 1 FROM sales_document s JOIN sales_allocation a ON a.sale_id=s.id WHERE s.id=NEW.id AND (s.finance_receipt_display=a.receipt_display OR s.finance_receipt_ref=a.id))
 OR EXISTS(SELECT 1 FROM sales_document s WHERE s.id=NEW.id AND s.expected_finance_minor>0 AND (SELECT count(*) FROM sales_allocation WHERE sale_id=s.id)>=20)
 THEN RAISE EXCEPTION 'Separate finance receipt requires a distinct verified number' USING ERRCODE='23514'; END IF;
 RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER sales_finance_receipt_reconciled AFTER INSERT OR UPDATE ON sales_document DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION sales_finance_receipt_reconcile();
`);}
export async function down(){throw new Error('Finance receipt rollback requires approved recovery.');}
