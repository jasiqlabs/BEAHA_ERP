// BE09 US003: scoped immutable transfer history read action.
export const config={transaction:true};
export async function up(knex){await knex.raw(String.raw`
INSERT INTO identity_actions(action_key,label,module_key,feature_label,kind,delivered,scope_kind,sensitive) VALUES
('stock_transfers.history','View transfer history','stock_transfers','Stock transfers','view',true,'location',false);
UPDATE identity_security_guard SET policy_version=policy_version+1 WHERE id=1;
`);}
export async function down(){throw new Error('Transfer history action rollback requires approved recovery.');}
