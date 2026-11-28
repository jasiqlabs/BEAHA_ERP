// BE-04 US-001: only actual attendance setup actions, no selfie or history actions yet.
export const config={transaction:true};
export async function up(knex){await knex.raw(String.raw`
INSERT INTO identity_actions(action_key,label,module_key,feature_label,kind,delivered,scope_kind,sensitive) VALUES
('attendance.settings.view','View attendance settings','attendance','Attendance settings','view',true,'location',false),
('attendance.settings.manage','Manage workplace settings','attendance','Attendance settings','edit',true,'location',false),
('attendance.roster.view','View attendance roster','attendance','Attendance roster','view',true,'location',false),
('attendance.roster.manage','Manage attendance roster','attendance','Attendance roster','edit',true,'location',false);
-- Apply approved initial HR defaults to unchanged, unassigned templates only.
-- Existing assigned or modified roles require explicit administrator review.
INSERT INTO identity_role_actions(role_id,action_key)
 SELECT r.id,a.action_key FROM identity_roles r CROSS JOIN identity_actions a
 WHERE r.template_key='hr_attendance_admin' AND r.version=1 AND r.active
 AND NOT EXISTS(SELECT 1 FROM identity_users u WHERE u.role_id=r.id AND u.active)
 AND a.action_key IN ('attendance.settings.view','attendance.settings.manage','attendance.roster.view','attendance.roster.manage')
 ON CONFLICT DO NOTHING;
UPDATE identity_security_guard SET policy_version=policy_version+1 WHERE id=1;
`);}
export async function down(){throw new Error('Attendance action rollback requires approved recovery.');}
