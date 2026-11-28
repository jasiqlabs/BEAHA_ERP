// BE07 US002: register only the delivered manual outward action.
export const config={transaction:true};
export async function up(knex){await knex.raw(String.raw`
INSERT INTO identity_actions(action_key,label,module_key,feature_label,kind,delivered,scope_kind,sensitive) VALUES
('inventory.outward','Record stock outward','inventory','Stock outward','create',true,'location',false);
INSERT INTO identity_role_actions(role_id,action_key)
 SELECT r.id,'inventory.outward' FROM identity_roles r
 WHERE r.template_key='warehouse_operator' AND r.version=1 AND r.active
 AND NOT EXISTS(SELECT 1 FROM identity_users u WHERE u.role_id=r.id AND u.active)
 ON CONFLICT DO NOTHING;
UPDATE identity_security_guard SET policy_version=policy_version+1 WHERE id=1;
`);}
export async function down(){throw new Error('Inventory action rollback requires approved recovery.');}
