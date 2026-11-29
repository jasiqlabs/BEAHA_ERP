// Candidate ordinary sales completion and historical read actions.
export const config={transaction:true};
export async function up(knex){await knex.raw(`
INSERT INTO identity_actions(action_key,label,module_key,feature_label,kind,delivered,scope_kind,sensitive) VALUES
('sales.pos.complete','Complete reviewed sales','sales','Point of sale','action',true,'location',true),
('sales.history.view','View sales register','sales','Sales register','view',true,'location',false),
('sales.invoice.view','View recorded invoices','sales','Sales register','view',true,'location',false),
('sales.receipt.view','View recorded receipts','sales','Sales register','view',true,'location',false);
UPDATE identity_security_guard SET policy_version=policy_version+1 WHERE id=1;
`);}
export async function down(){throw new Error('Sales completion rollback requires approved recovery.');}
