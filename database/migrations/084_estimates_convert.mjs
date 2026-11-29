// BE15 US002: conversion joins the existing sale operation, not a second posting engine.
export const config={transaction:true};
export async function up(knex){await knex.raw(String.raw`
CREATE FUNCTION estimates_conversion_operation_guard() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
 IF NEW.action_key='estimates.convert' AND NOT EXISTS(
  SELECT 1 FROM public.estimates_document e
  JOIN public.sales_document s ON s.id=e.completed_sale_ref AND s.branch_id=e.branch_id AND s.customer_id=e.customer_id
  JOIN public.sales_operation o ON o.sale_id=s.id AND o.branch_id=s.branch_id
  JOIN public.sales_audit a ON (a.actor_id,a.action_key,a.request_key)=(o.actor_id,o.action_key,o.request_key)
  WHERE a.safe_changes->'estimateSource'=jsonb_build_object('kind','ESTIMATE','estimateId',e.id::text,'expectedVersion',(e.version-1)::text)
   AND e.id=NEW.result_ref AND e.branch_id=NEW.branch_id AND e.version=NEW.result_version AND e.state='CONVERTED'
   AND s.assembly_state='COMPLETED' AND s.completed_by=NEW.actor_id AND coalesce(s.expected_finance_minor,0)=0
   AND o.actor_id=NEW.actor_id AND o.action_key='sales.pos.complete' AND o.request_key=NEW.request_key
 ) THEN RAISE EXCEPTION 'Conversion requires its original completed sales operation' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER estimates_conversion_operation_protect BEFORE INSERT ON estimates_operation FOR EACH ROW EXECUTE FUNCTION estimates_conversion_operation_guard();
REVOKE ALL ON FUNCTION estimates_conversion_operation_guard() FROM PUBLIC;
-- An estimate-bound sale cannot commit unless its source owner linked it in the same transaction.
CREATE FUNCTION estimates_sale_source_reconcile() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $estimate$
BEGIN
 IF jsonb_exists(NEW.safe_changes,'estimateSource') AND NOT EXISTS(
  SELECT 1 FROM public.sales_operation o
  JOIN public.estimates_document e ON e.completed_sale_ref=o.sale_id AND e.branch_id=o.branch_id
  JOIN public.estimates_operation x ON x.result_ref=e.id AND x.result_version=e.version AND x.branch_id=e.branch_id
  WHERE (o.actor_id,o.action_key,o.request_key)=(NEW.actor_id,NEW.action_key,NEW.request_key)
   AND (x.actor_id,x.action_key,x.request_key)=(NEW.actor_id,'estimates.convert',NEW.request_key)
   AND e.state='CONVERTED' AND NEW.safe_changes->'estimateSource'=jsonb_build_object('kind','ESTIMATE','estimateId',e.id::text,'expectedVersion',(e.version-1)::text)
 ) THEN RAISE EXCEPTION 'Estimate sale requires its matching conversion link' USING ERRCODE='23514'; END IF;
 RETURN NULL;
END $estimate$;
CREATE CONSTRAINT TRIGGER estimates_sale_source_reconciled AFTER INSERT ON sales_audit DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION estimates_sale_source_reconcile();
REVOKE ALL ON FUNCTION estimates_sale_source_reconcile() FROM PUBLIC;
INSERT INTO identity_actions(action_key,label,module_key,feature_label,kind,delivered,scope_kind,sensitive) VALUES
('estimates.convert','Convert estimate to invoice','estimates','Estimates','action',true,'location',true);
UPDATE identity_security_guard SET policy_version=policy_version+1 WHERE id=1;
`);}
export async function down(){throw new Error('Estimate conversion recovery requires approved forward fix or restore.');}
