// Nonproduction cashier DO evidence lookup; no default role grants or activation/posting action.
export const config={transaction:true};
export async function up(knex){await knex.raw(`
INSERT INTO identity_actions(action_key,label,module_key,feature_label,kind,delivered,scope_kind,sensitive) VALUES
('finance.do.lookup','Verify finance DO','finance-do','Finance DO lookup','action',true,'location',true);
UPDATE identity_security_guard SET policy_version=policy_version+1 WHERE id=1;
`);}
export async function down(){throw new Error('Finance lookup action rollback requires approved recovery.');}
