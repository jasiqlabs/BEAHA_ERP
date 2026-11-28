// BE04 US005: explicit versioned branch/month payroll policy; no active defaults.
export const config={transaction:true};
export async function up(knex){await knex.raw(String.raw`
CREATE TABLE attendance_payroll_policy (
 branch_id uuid NOT NULL,
 branch_type text NOT NULL DEFAULT 'BRANCH' CHECK(branch_type='BRANCH'),
 period_start date NOT NULL CHECK(period_start BETWEEN date '1900-01-01' AND date '9998-12-01' AND extract(day FROM period_start)=1),
 version bigint NOT NULL CHECK(version>0),
 deduction_base text NOT NULL CHECK(deduction_base IN ('MONTHLY','DAILY')),
 weekly_off_days smallint[] NOT NULL CHECK(cardinality(weekly_off_days)<=7 AND coalesce(array_ndims(weekly_off_days),1)=1),
 holidays date[] NOT NULL CHECK(cardinality(holidays)<=31 AND coalesce(array_ndims(holidays),1)=1),
 late_deduction boolean NOT NULL,
 grace_minutes smallint NOT NULL CHECK(grace_minutes BETWEEN 0 AND 1439 AND (late_deduction OR grace_minutes=0)),
 missing_clock_out text NOT NULL CHECK(missing_clock_out IN ('IGNORE','BLOCK')),
 partial_month text NOT NULL CHECK(partial_month IN ('CALENDAR_DAYS','WORKING_DAYS')),
 salary_revision text NOT NULL CHECK(salary_revision IN ('START','END')),
 recorded_by uuid NOT NULL REFERENCES identity_users(id) ON DELETE RESTRICT,
 recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(branch_id,period_start,version),
 FOREIGN KEY(branch_id,branch_type) REFERENCES locations_location(id,type) ON DELETE RESTRICT
);
CREATE FUNCTION attendance_payroll_policy_validate() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
 IF EXISTS(SELECT 1 FROM unnest(NEW.weekly_off_days) d WHERE d IS NULL OR d NOT BETWEEN 0 AND 6)
 OR (SELECT count(DISTINCT d) FROM unnest(NEW.weekly_off_days) d)<>cardinality(NEW.weekly_off_days)
 OR EXISTS(SELECT 1 FROM unnest(NEW.holidays) d WHERE d IS NULL OR d<NEW.period_start OR d>=NEW.period_start+interval '1 month')
 OR (SELECT count(DISTINCT d) FROM unnest(NEW.holidays) d)<>cardinality(NEW.holidays)
 OR NEW.version-1<>coalesce((SELECT max(version) FROM attendance_payroll_policy WHERE branch_id=NEW.branch_id AND period_start=NEW.period_start),0)
 THEN RAISE EXCEPTION 'Review the current payroll policy before saving' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER attendance_payroll_policy_insert BEFORE INSERT ON attendance_payroll_policy FOR EACH ROW EXECUTE FUNCTION attendance_payroll_policy_validate();
CREATE TRIGGER attendance_payroll_policy_immutable BEFORE UPDATE OR DELETE ON attendance_payroll_policy FOR EACH ROW EXECUTE FUNCTION attendance_immutable_history();
ALTER TABLE attendance_operation DROP CONSTRAINT attendance_operation_action_key_check,DROP CONSTRAINT attendance_operation_result_kind_check,DROP CONSTRAINT attendance_operation_context_check;
ALTER TABLE attendance_operation ADD CONSTRAINT attendance_operation_action_key_check CHECK(action_key IN ('attendance.settings.manage','attendance.roster.manage','attendance.own.mark','attendance.own.clock_out','attendance.payroll_policy.manage')),
 ADD CONSTRAINT attendance_operation_result_kind_check CHECK(result_kind IN ('SETTINGS','ROSTER','MARK','CLOCK_OUT','PAYROLL_POLICY')),
 ADD CONSTRAINT attendance_operation_context_check CHECK(
 (result_kind='SETTINGS' AND action_key='attendance.settings.manage' AND result_ref=branch_id AND result_date IS NULL AND result_version IS NOT NULL) OR
 (result_kind='ROSTER' AND action_key='attendance.roster.manage' AND result_date IS NOT NULL AND result_version IS NOT NULL) OR
 (result_kind='MARK' AND action_key='attendance.own.mark' AND result_date IS NOT NULL AND result_version IS NULL) OR
 (result_kind='CLOCK_OUT' AND action_key='attendance.own.clock_out' AND result_date IS NOT NULL AND result_version IS NULL) OR
 (result_kind='PAYROLL_POLICY' AND action_key='attendance.payroll_policy.manage' AND result_ref=branch_id AND result_date IS NOT NULL AND extract(day FROM result_date)=1 AND result_version IS NOT NULL));
ALTER TABLE attendance_audit DROP CONSTRAINT attendance_audit_event_key_check;
ALTER TABLE attendance_audit ADD CONSTRAINT attendance_audit_event_key_check CHECK(event_key IN ('attendance.settings.manage','attendance.roster.manage','attendance.own.mark','attendance.own.clock_out','attendance.payroll_policy.manage'));
INSERT INTO identity_actions(action_key,label,module_key,feature_label,kind,delivered,scope_kind,sensitive) VALUES
 ('attendance.payroll_policy.view','View payroll policy','attendance','Payroll policy','view',true,'location',true),
 ('attendance.payroll_policy.manage','Manage payroll policy','attendance','Payroll policy','action',true,'location',true);
UPDATE identity_security_guard SET policy_version=policy_version+1 WHERE id=1;
`);}
export async function down(){throw new Error('Payroll policy rollback requires approved backup and recovery.');}
