export const config={transaction:true};
export async function up(knex){await knex.raw(String.raw`
INSERT INTO identity_actions(action_key,label,module_key,feature_label,kind,delivered,scope_kind,sensitive) VALUES
('identity.roles.change_status','Change role status','identity','Roles','action',true,'organization',true),
('identity.roles.assigned_users','View assigned users','identity','Roles','action',true,'organization',false);
UPDATE identity_security_guard SET policy_version=policy_version+1 WHERE id=1;
`);}
export async function down(){throw new Error('Role lifecycle rollback requires approved recovery.');}
