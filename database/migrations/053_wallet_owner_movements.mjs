// BE11 US003 — extend the same immutable ledger to owner-only sale/return movements.
export const config={transaction:true};
export async function up(knex){await knex.raw(String.raw`
ALTER TABLE wallet_entry DROP CONSTRAINT wallet_entry_source_kind,
 ADD CONSTRAINT wallet_entry_source_kind CHECK(
 (source_kind IN ('MANUAL_CREDIT','RETURN_CREDIT') AND kind='CREDIT') OR
 (source_kind='SALE_DEBIT' AND kind='DEBIT'));
ALTER TABLE wallet_operation DROP CONSTRAINT wallet_operation_action,
 ADD CONSTRAINT wallet_operation_action CHECK(action_key IN ('wallet.credit','sales.pos.complete','sales_returns.credit_record'));
ALTER TABLE wallet_audit DROP CONSTRAINT wallet_audit_action,
 ADD CONSTRAINT wallet_audit_action CHECK(event_key IN ('wallet.credit','sales.pos.complete','sales_returns.credit_record'));
CREATE OR REPLACE FUNCTION wallet_entry_evidence() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
DECLARE o wallet_operation; a wallet_audit; expected_action text;
BEGIN
 expected_action:=CASE NEW.source_kind WHEN 'MANUAL_CREDIT' THEN 'wallet.credit'
  WHEN 'SALE_DEBIT' THEN 'sales.pos.complete' WHEN 'RETURN_CREDIT' THEN 'sales_returns.credit_record' ELSE NULL END;
 SELECT * INTO o FROM wallet_operation WHERE entry_id=NEW.id;
 SELECT * INTO a FROM wallet_audit WHERE entry_id=NEW.id;
 IF expected_action IS NULL OR o.entry_id IS NULL OR a.entry_id IS NULL
 OR o.actor_id<>NEW.actor_id OR a.actor_id<>NEW.actor_id OR o.location_id<>NEW.location_id OR a.location_id<>NEW.location_id
 OR o.payload_digest<>NEW.payload_digest OR a.event_key<>expected_action OR o.action_key<>expected_action OR a.request_key<>o.request_key
 OR (NEW.source_kind='MANUAL_CREDIT' AND o.request_key<>NEW.source_ref)
 THEN RAISE EXCEPTION 'Wallet ledger lacks matching operation and audit' USING ERRCODE='23514'; END IF;
 RETURN NULL;
END; $$;
`);}
export async function down(){throw new Error('Wallet owner movement rollback requires approved recovery.');}
