// Explicit document download permissions; no real numbering or tax policy activation.
export const config={transaction:true};
export async function up(knex){await knex.raw(`
INSERT INTO identity_actions(action_key,label,module_key,feature_label,kind,delivered,scope_kind,sensitive) VALUES
('sales.invoice.print','Download recorded invoice','sales','Sales register','action',true,'location',true),
('sales.receipt.print','Download recorded receipt','sales','Sales register','action',true,'location',true);
UPDATE identity_security_guard SET policy_version=policy_version+1 WHERE id=1;
`);}
export async function down(){throw new Error('Sales print permission rollback requires approved recovery.');}
