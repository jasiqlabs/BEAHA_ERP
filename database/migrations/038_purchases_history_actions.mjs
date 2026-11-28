// Explicit scoped history action; no existing-account grants or new write rights.
export const config={transaction:true};
export async function up(knex){await knex.raw(String.raw`
INSERT INTO identity_actions(action_key,label,module_key,feature_label,kind,delivered,scope_kind,sensitive) VALUES ('purchases.history','View purchase history','purchases','Purchase history','view',true,'location',false);
INSERT INTO identity_role_actions(role_id,action_key)
 SELECT r.id,'purchases.history' FROM identity_roles r WHERE r.template_key IN ('purchase_operator','accountant','admin_general_manager','branch_manager') AND r.active AND r.version=1 AND NOT EXISTS(SELECT 1 FROM identity_users u WHERE u.role_id=r.id AND u.active) ON CONFLICT DO NOTHING;
UPDATE identity_security_guard SET policy_version=policy_version+1 WHERE id=1;
`);}
export async function down(){throw new Error('Purchase history action rollback requires approved recovery.');}
