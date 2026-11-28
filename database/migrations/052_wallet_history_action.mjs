// BE11 US002: separate scoped history permission; no new financial writes.
export const config={transaction:true};
export async function up(knex){await knex.raw(String.raw`
INSERT INTO identity_actions(action_key,label,module_key,feature_label,kind,delivered,scope_kind,sensitive) VALUES
('wallet.history_view','View store credit history','wallet','Store credit history','view',true,'location',false);
UPDATE identity_security_guard SET policy_version=policy_version+1 WHERE id=1;
`);}
export async function down(){throw new Error('Wallet history action rollback requires approved recovery.');}
