// BE09 US002: deliver independent receipt permission only.
export const config={transaction:true};
export async function up(knex){await knex.raw(String.raw`
INSERT INTO identity_actions(action_key,label,module_key,feature_label,kind,delivered,scope_kind,sensitive) VALUES
('stock_transfers.receive','Receive stock transfers','stock_transfers','Stock transfers','action',true,'location',true);
UPDATE identity_security_guard SET policy_version=policy_version+1 WHERE id=1;
`);}
export async function down(){throw new Error('Stock transfer receipt rollback requires approved recovery.');}
