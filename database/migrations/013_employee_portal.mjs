// BE-03 US002: register only once the receiving hook and effective portal guard are composed.
export const config={transaction:true};
export async function up(knex){await knex.raw(String.raw`
ALTER TABLE employees_audit DROP CONSTRAINT employees_audit_event_key_check;
ALTER TABLE employees_audit ADD CONSTRAINT employees_audit_event_key_check CHECK(event_key IN ('employees.create','employees.edit','employees.change_status','employees.portal.access','employees.portal.revoked'));
CREATE INDEX employees_portal_receipt_lookup ON employees_audit(actor_id,request_key) WHERE event_key='employees.portal.access';
INSERT INTO identity_actions(action_key,label,module_key,feature_label,kind,delivered,scope_kind,sensitive)
 VALUES('employees.portal.access','Employee portal access','employees','Employee portal','portal',true,'self',false);
-- Do not silently grant existing active accounts; use the reviewed role editor for those.
INSERT INTO identity_role_actions(role_id,action_key)
 SELECT r.id,'employees.portal.access' FROM identity_roles r
 WHERE r.template_key='employee' AND NOT EXISTS(SELECT 1 FROM identity_users u WHERE u.role_id=r.id AND u.active)
 ON CONFLICT DO NOTHING;
UPDATE identity_security_guard SET policy_version=policy_version+1 WHERE id=1;
`);}
export async function down(){throw new Error('Portal grant rollback requires approved recovery.');}
