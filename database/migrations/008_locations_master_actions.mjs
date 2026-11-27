export const config={transaction:true};
export async function up(knex){await knex.raw(String.raw`
INSERT INTO identity_actions(action_key,label,module_key,feature_label,kind,delivered,scope_kind,sensitive) VALUES
('locations.view','View locations','locations','Locations','view',true,'location',false),
('locations.create','Create locations','locations','Locations','create',true,'organization',true),
('locations.edit','Edit locations','locations','Locations','edit',true,'location',true),
('locations.registration.view','View legal registration','locations','Legal registration','view',true,'location',false),
('locations.registration.manage','Manage legal registration','locations','Legal registration','edit',true,'location',true);
INSERT INTO identity_role_actions(role_id,action_key)
 SELECT id,'locations.view' FROM identity_roles WHERE template_key IN ('admin_general_manager','branch_manager') ON CONFLICT DO NOTHING;
UPDATE identity_security_guard SET policy_version=policy_version+1 WHERE id=1;
`);}
export async function down(){throw new Error('Location permissions rollback requires approved recovery.');}
