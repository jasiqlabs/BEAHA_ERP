// BE16 US001: lookup and selection review only; no refund/credit/completion grants.
export const config={transaction:true};
export async function up(knex){await knex.raw(`
INSERT INTO identity_actions(action_key,label,module_key,feature_label,kind,delivered,scope_kind,sensitive) VALUES
('sales_returns.view','View sales return eligibility','sales_returns','Sales returns','view',true,'location',false),
('sales_returns.lookup','Find original sale for return','sales_returns','Sales returns','action',true,'location',true),
('sales_returns.quote','Review selected return items','sales_returns','Sales returns','action',true,'location',true);
UPDATE identity_security_guard SET policy_version=policy_version+1 WHERE id=1;
`);}
export async function down(){throw new Error('Sales return permission recovery requires approved forward fix or restore.');}
