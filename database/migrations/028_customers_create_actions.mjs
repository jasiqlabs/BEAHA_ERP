// BE-06 US-001: only implemented directory, exact lookup and create actions.
export const config={transaction:true};
export async function up(knex){await knex.raw(String.raw`
INSERT INTO identity_actions(action_key,label,module_key,feature_label,kind,delivered,scope_kind,sensitive) VALUES
('customers.view','View customer directory','customers','Customers','view',true,'location',false),
('customers.lookup','Look up customer by mobile','customers','Customers','action',true,'location',false),
('customers.create','Create customer','customers','Customers','create',true,'location',false);
-- Only unchanged, unassigned default role templates receive approved initial grants.
-- Existing customized or assigned roles require explicit administrator review.
INSERT INTO identity_role_actions(role_id,action_key)
 SELECT r.id,a.action_key FROM identity_roles r CROSS JOIN identity_actions a
 WHERE r.template_key IN ('cashier','sales_executive') AND r.version=1 AND r.active
 AND NOT EXISTS(SELECT 1 FROM identity_users u WHERE u.role_id=r.id AND u.active)
 AND a.action_key IN ('customers.lookup','customers.create')
 ON CONFLICT DO NOTHING;
UPDATE identity_security_guard SET policy_version=policy_version+1 WHERE id=1;
`);}
export async function down(){throw new Error('Customer action rollback requires approved recovery.');}
