export const config={transaction:true};
export async function up(knex){await knex.raw(String.raw`
INSERT INTO identity_actions(action_key,label,module_key,feature_label,kind,delivered,scope_kind,sensitive) VALUES ('identity.users.change_status','Change user status','identity','Users','action',true,'organization',true);
UPDATE identity_security_guard SET policy_version=policy_version+1 WHERE id=1;
`);}
export async function down(){throw new Error('Identity lifecycle rollback requires approved recovery.');}
