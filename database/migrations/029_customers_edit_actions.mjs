// BE-06 US-002: deliver only implemented edit and distinct sensitive correction.
export const config={transaction:true};
export async function up(knex){await knex.raw(String.raw`
INSERT INTO identity_actions(action_key,label,module_key,feature_label,kind,delivered,scope_kind,sensitive) VALUES
('customers.edit','Edit customer details','customers','Customers','edit',true,'location',false),
('customers.correct_mobile','Correct customer mobile','customers','Customers','action',true,'location',true);
INSERT INTO identity_role_actions(role_id,action_key)
 SELECT r.id,'customers.edit' FROM identity_roles r
 WHERE r.template_key='sales_executive' AND r.version=1 AND r.active
 AND NOT EXISTS(SELECT 1 FROM identity_users u WHERE u.role_id=r.id AND u.active)
 ON CONFLICT DO NOTHING;
UPDATE identity_security_guard SET policy_version=policy_version+1 WHERE id=1;
`);}
export async function down(){throw new Error('Customer action rollback requires approved recovery.');}
