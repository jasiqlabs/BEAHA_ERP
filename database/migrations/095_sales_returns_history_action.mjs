// BE16 US003: read-only history action; no new posting grant.
export const config={transaction:true};
export async function up(knex){await knex.raw(`
INSERT INTO identity_actions(action_key,label,module_key,feature_label,kind,delivered,scope_kind,sensitive) VALUES
('sales_returns.history','View recorded sales returns','sales_returns','Sales returns','view',true,'location',false);
UPDATE identity_security_guard SET policy_version=policy_version+1 WHERE id=1;
`);}
export async function down(){throw new Error('Sales return history permission recovery requires approved forward fix or restore.');}
