// BE-04 US-003: distinct history, scoped records and sensitive photo permission.
export const config={transaction:true};
export async function up(knex){await knex.raw(String.raw`
INSERT INTO identity_actions(action_key,label,module_key,feature_label,kind,delivered,scope_kind,sensitive) VALUES
('attendance.own.history','View own attendance history','attendance','Own attendance','view',true,'self',false),
('attendance.records.view','View branch attendance records','attendance','Attendance records','view',true,'location',false),
('attendance.records.selfie_view','View private attendance selfies','attendance','Attendance records','view',true,'location',true);
-- Never silently grant existing assigned or modified ordinary roles, or sensitive image access.
INSERT INTO identity_role_actions(role_id,action_key)
 SELECT r.id,a.action_key FROM identity_roles r JOIN identity_actions a ON
 (r.template_key='employee' AND a.action_key='attendance.own.history') OR
 (r.template_key='hr_attendance_admin' AND a.action_key='attendance.records.view')
 WHERE r.version=1 AND r.active AND NOT EXISTS(SELECT 1 FROM identity_users u WHERE u.role_id=r.id AND u.active)
 AND (r.template_key<>'employee' OR EXISTS(SELECT 1 FROM identity_role_actions g WHERE g.role_id=r.id AND g.action_key='employees.portal.access'))
 ON CONFLICT DO NOTHING;
UPDATE identity_security_guard SET policy_version=policy_version+1 WHERE id=1;
`);}
export async function down(){throw new Error('Attendance history action rollback requires approved recovery.');}
