// Conditional return combinations remain blocked, not automatically written off.
export const config={transaction:true};
export async function up(knex){await knex.raw(String.raw`
-- Both directions use the original parent row as the serialization point.
CREATE FUNCTION sales_settlement_return_exclusion() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
 IF TG_TABLE_NAME='sales_later_settlement' THEN
  PERFORM 1 FROM public.sales_document WHERE id=NEW.document_id AND assembly_state='COMPLETED' FOR UPDATE;
  IF NOT FOUND OR EXISTS(SELECT 1 FROM public.sales_returns_document WHERE original_sale_id=NEW.document_id) THEN
   RAISE EXCEPTION 'Existing return requires settlement review' USING ERRCODE='23514';
  END IF;
 ELSE
  -- Existing legacy returns still proceed when there is no subsequent settlement.
  -- Reject non-current snapshots to avoid an invisible concurrent settlement.
  IF current_setting('transaction_isolation')<>'read committed' THEN
   RAISE EXCEPTION 'Return requires current invoice facts' USING ERRCODE='23514';
  END IF;
  PERFORM 1 FROM public.sales_document WHERE id=NEW.original_sale_id AND assembly_state='COMPLETED' FOR UPDATE;
  IF NOT FOUND OR EXISTS(SELECT 1 FROM public.sales_later_settlement WHERE document_id=NEW.original_sale_id) THEN
   RAISE EXCEPTION 'Subsequent payment requires return review' USING ERRCODE='23514';
  END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER sales_later_settlement_return_exclusion BEFORE INSERT ON sales_later_settlement
 FOR EACH ROW EXECUTE FUNCTION sales_settlement_return_exclusion();
CREATE TRIGGER sales_returns_document_later_payment_exclusion BEFORE INSERT ON sales_returns_document
 FOR EACH ROW EXECUTE FUNCTION sales_settlement_return_exclusion();


-- Both directions use the original parent row as the serialization point.
CREATE FUNCTION purchases_settlement_return_exclusion() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
 IF TG_TABLE_NAME='purchases_later_settlement' THEN
  PERFORM 1 FROM public.purchases_document WHERE id=NEW.document_id AND state='COMPLETED' FOR UPDATE;
  IF NOT FOUND OR EXISTS(SELECT 1 FROM public.purchase_returns_document WHERE original_purchase_id=NEW.document_id) THEN
   RAISE EXCEPTION 'Existing return requires settlement review' USING ERRCODE='23514';
  END IF;
 ELSE
  -- Existing legacy returns still proceed when there is no subsequent settlement.
  -- Reject non-current snapshots to avoid an invisible concurrent settlement.
  IF current_setting('transaction_isolation')<>'read committed' THEN
   RAISE EXCEPTION 'Return requires current invoice facts' USING ERRCODE='23514';
  END IF;
  PERFORM 1 FROM public.purchases_document WHERE id=NEW.original_purchase_id AND state='COMPLETED' FOR UPDATE;
  IF NOT FOUND OR EXISTS(SELECT 1 FROM public.purchases_later_settlement WHERE document_id=NEW.original_purchase_id) THEN
   RAISE EXCEPTION 'Subsequent payment requires return review' USING ERRCODE='23514';
  END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER purchases_later_settlement_return_exclusion BEFORE INSERT ON purchases_later_settlement
 FOR EACH ROW EXECUTE FUNCTION purchases_settlement_return_exclusion();
CREATE TRIGGER purchase_returns_document_later_payment_exclusion BEFORE INSERT ON purchase_returns_document
 FOR EACH ROW EXECUTE FUNCTION purchases_settlement_return_exclusion();
`);}
export async function down(){throw new Error('Return settlement safeguards require approved non-destructive recovery.');}
