// BE04 US006: immutable monthly salary slip, no ledger or payment.
export const config={transaction:true};
export async function up(knex){await knex.raw(String.raw`
CREATE TABLE attendance_payslip (
 id uuid PRIMARY KEY,
 employee_id uuid NOT NULL REFERENCES employees_profile(id) ON DELETE RESTRICT,
 branch_id uuid NOT NULL,
 branch_type text NOT NULL DEFAULT 'BRANCH' CHECK(branch_type='BRANCH'),
 period_start date NOT NULL CHECK(period_start BETWEEN date '1900-01-01' AND date '9998-12-01' AND extract(day FROM period_start)=1),
 policy_version bigint NOT NULL CHECK(policy_version>0),
 salary_profile_version bigint NOT NULL CHECK(salary_profile_version>0),
 eligible_from date NOT NULL,
 eligible_to date NOT NULL,
 company_name text NOT NULL CHECK(length(btrim(company_name))>0),
 employee_name text NOT NULL CHECK(length(btrim(employee_name))>0),
 branch_name text NOT NULL CHECK(length(btrim(branch_name))>0),
 base_monthly_minor bigint NOT NULL CHECK(base_monthly_minor>=0),
 gross_minor bigint NOT NULL CHECK(gross_minor>=0 AND gross_minor<=base_monthly_minor),
 working_days smallint NOT NULL CHECK(working_days BETWEEN 1 AND 31),
 present_days smallint NOT NULL CHECK(present_days BETWEEN 0 AND 31),
 absent_days smallint NOT NULL CHECK(absent_days BETWEEN 0 AND 31),
 allowed_absences smallint NOT NULL CHECK(allowed_absences BETWEEN 0 AND 31),
 excess_absences smallint NOT NULL CHECK(excess_absences BETWEEN 0 AND 31),
 late_days smallint NOT NULL CHECK(late_days BETWEEN 0 AND 31),
 deduction_basis_points integer NOT NULL CHECK(deduction_basis_points BETWEEN 0 AND 10000),
 deduction_minor bigint NOT NULL CHECK(deduction_minor>=0 AND deduction_minor<=gross_minor),
 net_minor bigint NOT NULL CHECK(net_minor>=0 AND net_minor=gross_minor-deduction_minor),
 review_fingerprint bytea NOT NULL CHECK(octet_length(review_fingerprint)=32),
 issued_by uuid NOT NULL REFERENCES identity_users(id) ON DELETE RESTRICT,
 generated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 CONSTRAINT attendance_payslip_employee_period_key UNIQUE(employee_id,period_start),
 FOREIGN KEY(branch_id,branch_type) REFERENCES locations_location(id,type) ON DELETE RESTRICT,
 FOREIGN KEY(branch_id,period_start,policy_version) REFERENCES attendance_payroll_policy(branch_id,period_start,version) ON DELETE RESTRICT,
 FOREIGN KEY(employee_id,salary_profile_version) REFERENCES employees_salary_revision(employee_id,profile_version) ON DELETE RESTRICT,
 CHECK(eligible_from>=period_start AND eligible_to>=eligible_from AND eligible_to<period_start+interval '1 month'),
 CHECK(working_days<=eligible_to-eligible_from+1 AND present_days+absent_days=working_days AND excess_absences=greatest(absent_days-allowed_absences,0) AND late_days<=present_days),
 CHECK((generated_at AT TIME ZONE 'Asia/Kolkata')::date>=period_start+interval '1 month')
);
CREATE INDEX attendance_payslip_admin_page ON attendance_payslip(branch_id,period_start,lower(employee_name),id);
CREATE INDEX attendance_payslip_own_page ON attendance_payslip(employee_id,period_start DESC,id);
CREATE TRIGGER attendance_payslip_immutable BEFORE UPDATE OR DELETE ON attendance_payslip FOR EACH ROW EXECUTE FUNCTION attendance_immutable_history();
ALTER TABLE attendance_operation DROP CONSTRAINT attendance_operation_action_key_check,DROP CONSTRAINT attendance_operation_result_kind_check,DROP CONSTRAINT attendance_operation_context_check;
ALTER TABLE attendance_operation ADD CONSTRAINT attendance_operation_action_key_check CHECK(action_key IN ('attendance.settings.manage','attendance.roster.manage','attendance.own.mark','attendance.own.clock_out','attendance.payroll_policy.manage','attendance.payroll.issue')),
 ADD CONSTRAINT attendance_operation_result_kind_check CHECK(result_kind IN ('SETTINGS','ROSTER','MARK','CLOCK_OUT','PAYROLL_POLICY','PAYSLIP')),
 ADD CONSTRAINT attendance_operation_context_check CHECK(
 (result_kind='SETTINGS' AND action_key='attendance.settings.manage' AND result_ref=branch_id AND result_date IS NULL AND result_version IS NOT NULL) OR
 (result_kind='ROSTER' AND action_key='attendance.roster.manage' AND result_date IS NOT NULL AND result_version IS NOT NULL) OR
 (result_kind='MARK' AND action_key='attendance.own.mark' AND result_date IS NOT NULL AND result_version IS NULL) OR
 (result_kind='CLOCK_OUT' AND action_key='attendance.own.clock_out' AND result_date IS NOT NULL AND result_version IS NULL) OR
 (result_kind='PAYROLL_POLICY' AND action_key='attendance.payroll_policy.manage' AND result_ref=branch_id AND result_date IS NOT NULL AND extract(day FROM result_date)=1 AND result_version IS NOT NULL) OR
 (result_kind='PAYSLIP' AND action_key='attendance.payroll.issue' AND result_date IS NOT NULL AND extract(day FROM result_date)=1 AND result_version IS NULL));
ALTER TABLE attendance_audit DROP CONSTRAINT attendance_audit_event_key_check;
ALTER TABLE attendance_audit ADD CONSTRAINT attendance_audit_event_key_check CHECK(event_key IN ('attendance.settings.manage','attendance.roster.manage','attendance.own.mark','attendance.own.clock_out','attendance.payroll_policy.manage','attendance.payroll.issue'));
INSERT INTO identity_actions(action_key,label,module_key,feature_label,kind,delivered,scope_kind,sensitive) VALUES
 ('attendance.payroll.issue','Generate monthly payslips','attendance','Monthly payroll','action',true,'location',true),
 ('attendance.own.payslips','View own payslips','attendance','Own payslips','view',true,'self',true);
UPDATE identity_security_guard SET policy_version=policy_version+1 WHERE id=1;
`);}
export async function down(){throw new Error('Payslip rollback requires approved backup and recovery.');}
