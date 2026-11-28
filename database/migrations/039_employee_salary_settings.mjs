// BE03 US004: immutable revisions, no defaults/backfill, no salary calculation.
export const config={transaction:true};
export async function up(knex){await knex.raw(String.raw`
CREATE TABLE employees_salary_revision (
 employee_id uuid NOT NULL REFERENCES employees_profile(id) ON DELETE RESTRICT,
 profile_version bigint NOT NULL CHECK(profile_version>0),
 branch_id uuid NOT NULL REFERENCES locations_location(id) ON DELETE RESTRICT,
 base_monthly_minor bigint NOT NULL CHECK(base_monthly_minor>=0),
 deduction_basis_points integer NOT NULL CHECK(deduction_basis_points BETWEEN 0 AND 10000),
 working_start time(0) NOT NULL CHECK(working_start<time '24:00' AND extract(second FROM working_start)=0),
 allowed_absence_days smallint NOT NULL CHECK(allowed_absence_days BETWEEN 0 AND 31),
 recorded_by uuid NOT NULL REFERENCES identity_users(id) ON DELETE RESTRICT,
 recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(employee_id,profile_version)
);
CREATE FUNCTION employees_validate_salary_revision() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM employees_profile WHERE id=NEW.employee_id AND version=NEW.profile_version AND branch_id=NEW.branch_id FOR SHARE) THEN
  RAISE EXCEPTION 'Review the current employee profile before saving salary settings' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER employees_salary_revision_insert BEFORE INSERT ON employees_salary_revision FOR EACH ROW EXECUTE FUNCTION employees_validate_salary_revision();
CREATE TRIGGER employees_salary_revision_immutable BEFORE UPDATE OR DELETE ON employees_salary_revision FOR EACH ROW EXECUTE FUNCTION employees_immutable_history();
ALTER TABLE employees_operation ADD COLUMN salary_permission_required boolean NOT NULL DEFAULT false;
INSERT INTO identity_actions(action_key,label,module_key,feature_label,kind,delivered,scope_kind,sensitive) VALUES
 ('employees.payroll_settings.view','View employee salary settings','employees','Salary settings','view',true,'location',true),
 ('employees.payroll_settings.manage','Manage employee salary settings','employees','Salary settings','action',true,'location',true);
UPDATE identity_security_guard SET policy_version=policy_version+1 WHERE id=1;
`);}
export async function down(){throw new Error('Salary settings rollback requires approved backup and recovery.');}
