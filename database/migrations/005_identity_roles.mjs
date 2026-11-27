export const config={transaction:true};
export async function up(knex){await knex.raw(String.raw`
INSERT INTO identity_actions(action_key,label,module_key,feature_label,kind,delivered,scope_kind,sensitive) VALUES
('identity.roles.view','View roles','identity','Roles','view',true,'organization',false),
('identity.roles.create','Create roles','identity','Roles','create',true,'organization',true),
('identity.roles.edit','Edit roles','identity','Roles','edit',true,'organization',true),
('identity.roles.manage_grants','Manage permissions','identity','Roles','action',true,'organization',true),
('identity.roles.history','View role history','identity','Roles','action',true,'organization',false);
UPDATE identity_security_guard SET policy_version=policy_version+1 WHERE id=1;
`);}
export async function down(){throw new Error('Role administration rollback requires approved recovery.');}
