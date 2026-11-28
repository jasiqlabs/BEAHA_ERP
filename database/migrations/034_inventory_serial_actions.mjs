// BE07 US003: delivered scoped serial actions; photo access is explicit.
export const config={transaction:true};
export async function up(knex){await knex.raw(String.raw`
INSERT INTO identity_actions(action_key,label,module_key,feature_label,kind,delivered,scope_kind,sensitive) VALUES
('inventory.serial.view','View stock serials','inventory','Serial portal','view',true,'location',false),
('inventory.serial.lookup','Find stock serials','inventory','Serial portal','view',true,'location',false),
('inventory.serial.photo_view','View private unit photo','inventory','Serial portal','view',true,'location',false),
('inventory.serial.photo_edit','Replace private unit photo','inventory','Serial portal','action',true,'location',false);
INSERT INTO identity_role_actions(role_id,action_key)
 SELECT r.id,a.action_key FROM identity_roles r CROSS JOIN identity_actions a
 WHERE r.version=1 AND r.active AND NOT EXISTS(SELECT 1 FROM identity_users u WHERE u.role_id=r.id AND u.active)
 AND r.template_key IN ('warehouse_operator','admin_general_manager','branch_manager')
 AND a.action_key IN ('inventory.serial.view','inventory.serial.lookup')
 ON CONFLICT DO NOTHING;
UPDATE identity_security_guard SET policy_version=policy_version+1 WHERE id=1;
`);}
export async function down(){throw new Error('Inventory action rollback requires approved recovery.');}
