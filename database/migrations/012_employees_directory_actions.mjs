// Register only delivered US-001 employee actions; no portal or status until their stories.
export const config={transaction:true};
export async function up(knex){await knex.raw(String.raw`
INSERT INTO identity_actions(action_key,label,module_key,feature_label,kind,delivered,scope_kind,sensitive) VALUES
('employees.view','View employees','employees','Employees','view',true,'location',false),
('employees.create','Create employee profiles','employees','Employees','create',true,'location',false),
('employees.edit','Reassign employee branch','employees','Employees','edit',true,'location',false);
INSERT INTO identity_role_actions(role_id,action_key)
 SELECT r.id,a.action_key FROM identity_roles r CROSS JOIN identity_actions a
 WHERE r.template_key='hr_attendance_admin' AND a.action_key IN ('employees.view','employees.create','employees.edit') ON CONFLICT DO NOTHING;
UPDATE identity_security_guard SET policy_version=policy_version+1 WHERE id=1;
`);}
export async function down(){throw new Error('Employee permissions rollback requires approved recovery.');}
