// BE07 US001: only implemented stock/history, inward and private stage actions.
export const config={transaction:true};
export async function up(knex){await knex.raw(String.raw`
INSERT INTO identity_actions(action_key,label,module_key,feature_label,kind,delivered,scope_kind,sensitive) VALUES
('inventory.stock.view','View stock availability','inventory','Stock availability','view',true,'location',false),
('inventory.movement.view','View stock movement history','inventory','Stock history','view',true,'location',false),
('inventory.inward','Record stock inward','inventory','Stock inward','create',true,'location',false),
('inventory.serial.photo_upload','Upload private stock photo','inventory','Stock inward','action',true,'location',false);
-- Same conservative template policy as BE06. Explicit photo permission only.
INSERT INTO identity_role_actions(role_id,action_key)
 SELECT r.id,a.action_key FROM identity_roles r CROSS JOIN identity_actions a
 WHERE r.version=1 AND r.active AND NOT EXISTS(SELECT 1 FROM identity_users u WHERE u.role_id=r.id AND u.active)
 AND ((r.template_key='warehouse_operator' AND a.action_key IN ('inventory.stock.view','inventory.movement.view','inventory.inward'))
 OR (r.template_key IN ('admin_general_manager','branch_manager') AND a.action_key IN ('inventory.stock.view','inventory.movement.view'))
 OR (r.template_key IN ('cashier','sales_executive') AND a.action_key='inventory.stock.view'))
 ON CONFLICT DO NOTHING;
UPDATE identity_security_guard SET policy_version=policy_version+1 WHERE id=1;
`);}
export async function down(){throw new Error('Inventory action rollback requires approved recovery.');}
