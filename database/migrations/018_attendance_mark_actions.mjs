// BE-04 US-002: register self mark only after implemented owner route and guard.
export const config={transaction:true};
export async function up(knex){await knex.raw(String.raw`
INSERT INTO identity_actions(action_key,label,module_key,feature_label,kind,delivered,scope_kind,sensitive)
 VALUES('attendance.own.mark','Mark own attendance','attendance','Own attendance','action',true,'self',false);
INSERT INTO identity_role_actions(role_id,action_key)
 SELECT r.id,'attendance.own.mark' FROM identity_roles r
 WHERE r.template_key='employee' AND r.version=1 AND r.active
 AND EXISTS(SELECT 1 FROM identity_role_actions g WHERE g.role_id=r.id AND g.action_key='employees.portal.access')
 AND NOT EXISTS(SELECT 1 FROM identity_users u WHERE u.role_id=r.id AND u.active)
 ON CONFLICT DO NOTHING;
UPDATE identity_security_guard SET policy_version=policy_version+1 WHERE id=1;
`);}
export async function down(){throw new Error('Attendance action rollback requires approved recovery.');}
