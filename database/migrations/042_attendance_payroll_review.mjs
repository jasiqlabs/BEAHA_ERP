// BE04 US005 review: bounded employee history/salary access and delivered sensitive actions.
export const config={transaction:true};
export async function up(knex){await knex.raw(String.raw`
CREATE INDEX employees_audit_payroll_scope ON employees_audit(branch_id,occurred_at,employee_id) WHERE event_key IN ('employees.create','employees.edit','employees.change_status');
CREATE INDEX employees_salary_revision_payroll_cutoff ON employees_salary_revision(employee_id,recorded_at DESC,profile_version DESC);
INSERT INTO identity_actions(action_key,label,module_key,feature_label,kind,delivered,scope_kind,sensitive) VALUES
 ('attendance.payroll.view','View monthly payroll','attendance','Monthly payroll','view',true,'location',true),
 ('attendance.payroll.review','Review monthly payroll','attendance','Monthly payroll','action',true,'location',true);
UPDATE identity_security_guard SET policy_version=policy_version+1 WHERE id=1;
`);}
export async function down(){throw new Error('Payroll review rollback requires approved recovery.');}
