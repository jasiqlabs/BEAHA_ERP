export const config={transaction:true};
export async function up(knex){await knex.raw(String.raw`
INSERT INTO identity_actions(action_key,label,module_key,feature_label,kind,delivered,scope_kind,sensitive) VALUES
('locations.assign_scope','Assign location access','locations','Location assignments','action',true,'location',true),
('locations.context','Choose working location','locations','Working location','action',true,'location',false);
INSERT INTO identity_role_actions(role_id,action_key)
 SELECT id,'locations.context' FROM identity_roles WHERE template_key IS NOT NULL AND template_key NOT IN ('master_admin','employee') ON CONFLICT DO NOTHING;
UPDATE identity_security_guard SET policy_version=policy_version+1 WHERE id=1;
`);}
export async function down(){throw new Error('Location scope rollback requires approved recovery.');}
