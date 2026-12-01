// BE17 US001: lookup and selection review only; no completion or settlement grants.
export const config={transaction:true};
export async function up(knex){await knex.raw(`
INSERT INTO identity_actions(action_key,label,module_key,feature_label,kind,delivered,scope_kind,sensitive) VALUES
('purchase_returns.view','View purchase return eligibility','purchase_returns','Purchase returns','view',true,'location',false),
('purchase_returns.lookup','Find original purchase for return','purchase_returns','Purchase returns','action',true,'location',true),
('purchase_returns.quote','Review selected purchase return items','purchase_returns','Purchase returns','action',true,'location',true);
UPDATE identity_security_guard SET policy_version=policy_version+1 WHERE id=1;
`);}
export async function down(){throw new Error('Purchase return permission recovery requires approved forward fix or restore.');}
