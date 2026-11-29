// BE14 receiving extension, inactive until actual finance composition is approved.
export const config={transaction:true};
export async function up(knex){await knex.raw(String.raw`
ALTER TABLE sales_document ADD COLUMN expected_finance_minor bigint NOT NULL DEFAULT 0 CHECK(expected_finance_minor>=0 AND paid_minor::numeric+expected_finance_minor<=payable_minor);
CREATE FUNCTION sales_finance_expected_reconcile() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE expected bigint; actual bigint;
BEGIN
 SELECT expected_finance_minor INTO STRICT expected FROM public.sales_document WHERE id=NEW.id;
 SELECT expected_finance_minor INTO actual FROM public.finance_do_use WHERE sale_id=NEW.id;
 IF (expected=0 AND actual IS NOT NULL) OR (expected>0 AND actual IS DISTINCT FROM expected) THEN RAISE EXCEPTION 'Expected finance allocation requires its matching immutable DO use' USING ERRCODE='23514'; END IF;
 RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER sales_finance_expected_reconciled AFTER INSERT OR UPDATE ON sales_document DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION sales_finance_expected_reconcile();
CREATE FUNCTION finance_do_use_expected_reconcile() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.sales_document s WHERE s.id=NEW.sale_id AND s.expected_finance_minor=NEW.expected_finance_minor AND s.assembly_state='COMPLETED') THEN RAISE EXCEPTION 'Finance use requires its matching expected allocation' USING ERRCODE='23514'; END IF;
 RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER finance_do_use_expected_reconciled AFTER INSERT ON finance_do_use DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION finance_do_use_expected_reconcile();
REVOKE ALL ON FUNCTION sales_finance_expected_reconcile() FROM PUBLIC;
REVOKE ALL ON FUNCTION finance_do_use_expected_reconcile() FROM PUBLIC;
`);}
export async function down(){throw new Error('Expected finance allocation rollback requires approved recovery.');}
