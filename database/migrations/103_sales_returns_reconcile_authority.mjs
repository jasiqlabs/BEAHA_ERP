// BE16: align deferred aggregate reconciliation with the existing protected posting/source authority rule.
export const config={transaction:true};
export async function up(knex){await knex.raw(String.raw`
CREATE OR REPLACE FUNCTION sales_returns_reconcile() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
DECLARE h sales_returns_document%ROWTYPE; n bigint; line_total numeric; refund_total numeric; credit_total numeric;
BEGIN
 SELECT * INTO STRICT h FROM sales_returns_document WHERE id=NEW.id;
 IF h.assembly_state<>'COMPLETED' THEN RAISE EXCEPTION 'Incomplete return cannot commit' USING ERRCODE='23514'; END IF;
 SELECT count(*),coalesce(sum(allocated_total_minor::numeric),0) INTO n,line_total FROM sales_returns_line WHERE return_id=h.id;
 SELECT coalesce(sum(amount_minor::numeric) FILTER(WHERE kind='RECORDED_REFUND'),0),coalesce(sum(amount_minor::numeric) FILTER(WHERE kind='INTERNAL_STORE_CREDIT'),0)
 INTO refund_total,credit_total FROM sales_returns_settlement WHERE return_id=h.id;
 IF n<1 OR line_total+h.document_rounding_minor<>h.total_minor OR refund_total<>h.refund_minor OR credit_total<>h.credit_minor
 OR NOT EXISTS(SELECT FROM sales_returns_operation o JOIN sales_returns_audit a ON a.return_id=o.return_id
 WHERE o.return_id=h.id AND o.branch_id=h.branch_id AND o.actor_id=h.posted_by AND a.branch_id=h.branch_id AND a.actor_id=h.posted_by)
 THEN RAISE EXCEPTION 'Return totals or operation evidence do not reconcile' USING ERRCODE='23514'; END IF;
 IF NOT EXISTS(SELECT FROM sales_returns_posting_authority p
 JOIN sales_returns_verified_authority v ON v.original_sale_id=p.original_sale_id AND v.policy_revision=p.policy_revision
 JOIN sales_document s ON s.id=p.original_sale_id
 WHERE p.verification_ref=h.posting_verification_ref AND p.original_sale_id=h.original_sale_id
 AND p.branch_id=h.branch_id AND p.policy_revision=h.posting_policy_revision AND p.actor_id=h.posted_by
 AND p.active AND v.active AND v.branch_id=h.branch_id
 AND p.template_revision IS NOT DISTINCT FROM h.template_revision
 AND s.assembly_state='COMPLETED' AND s.branch_id=h.branch_id AND s.customer_id=h.customer_id
 AND s.classification=v.classification AND s.expected_finance_minor=0
 AND v.eligible_received_minor<=s.paid_minor AND s.paid_minor<=s.payable_minor)
 THEN RAISE EXCEPTION 'Verified original sale and active return posting authority required' USING ERRCODE='23514'; END IF;
 RETURN NULL;
END $$;
`);}
export async function down(){throw new Error('Return authority reconciliation recovery requires approved forward fix or restore.');}
