// BE-04 US-001: only settings, roster and their atomic audit/recovery records.
export const config={transaction:true};
export async function up(knex){await knex.raw(String.raw`
CREATE TABLE attendance_settings (
 branch_id uuid PRIMARY KEY,
 branch_type text NOT NULL DEFAULT 'BRANCH' CHECK(branch_type='BRANCH'),
 geofence_enabled boolean NOT NULL,
 latitude numeric(9,6) CHECK(latitude BETWEEN -90 AND 90),
 longitude numeric(9,6) CHECK(longitude BETWEEN -180 AND 180),
 radius_m numeric(9,2) CHECK(radius_m > 0 AND radius_m <= 9999999.99),
 work_start time CHECK(work_start < time '24:00'),
 version bigint NOT NULL DEFAULT 1 CHECK(version>0),
 updated_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(branch_id,branch_type) REFERENCES locations_location(id,type) ON DELETE RESTRICT,
 CHECK(NOT geofence_enabled OR (latitude IS NOT NULL AND longitude IS NOT NULL AND radius_m IS NOT NULL))
);
CREATE TABLE attendance_roster (
 employee_id uuid NOT NULL REFERENCES employees_profile(id) ON DELETE RESTRICT,
 business_date date NOT NULL,
 branch_id uuid NOT NULL,
 branch_type text NOT NULL DEFAULT 'BRANCH' CHECK(branch_type='BRANCH'),
 scheduled boolean NOT NULL,
 start_time time CHECK(start_time < time '24:00'),
 version bigint NOT NULL DEFAULT 1 CHECK(version>0),
 updated_by uuid NOT NULL REFERENCES identity_users(id) ON DELETE RESTRICT,
 PRIMARY KEY(employee_id,business_date),
 FOREIGN KEY(branch_id,branch_type) REFERENCES locations_location(id,type) ON DELETE RESTRICT,
 CHECK(NOT scheduled OR start_time IS NOT NULL)
);
CREATE INDEX attendance_roster_scope ON attendance_roster(branch_id,business_date,scheduled,employee_id);
CREATE TABLE attendance_operation (
 actor_id uuid NOT NULL REFERENCES identity_users(id) ON DELETE RESTRICT,
 action_key text NOT NULL CHECK(action_key IN ('attendance.settings.manage','attendance.roster.manage')),
 request_key uuid NOT NULL,
 branch_id uuid NOT NULL REFERENCES locations_location(id) ON DELETE RESTRICT,
 digest bytea NOT NULL CHECK(octet_length(digest)=32),
 result_kind text NOT NULL CHECK(result_kind IN ('SETTINGS','ROSTER')),
 result_ref uuid NOT NULL,
 result_date date,
 result_version bigint NOT NULL CHECK(result_version>0),
 completed_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(actor_id,action_key,request_key),
 CHECK((result_kind='SETTINGS' AND action_key='attendance.settings.manage' AND result_ref=branch_id AND result_date IS NULL)
 OR (result_kind='ROSTER' AND action_key='attendance.roster.manage' AND result_date IS NOT NULL))
);
CREATE TABLE attendance_audit (
 id uuid PRIMARY KEY,
 actor_id uuid NOT NULL REFERENCES identity_users(id) ON DELETE RESTRICT,
 branch_id uuid NOT NULL REFERENCES locations_location(id) ON DELETE RESTRICT,
 event_key text NOT NULL CHECK(event_key IN ('attendance.settings.manage','attendance.roster.manage')),
 target_ref uuid NOT NULL,
 occurred_at timestamptz NOT NULL DEFAULT now(),
 request_key uuid NOT NULL,
 safe_changes jsonb NOT NULL CHECK(jsonb_typeof(safe_changes)='object')
);
CREATE INDEX attendance_audit_scope ON attendance_audit(branch_id,occurred_at DESC,id);
CREATE FUNCTION attendance_settings_protect() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Attendance settings must be retained' USING ERRCODE='23514'; END IF;
 IF NEW.branch_id IS DISTINCT FROM OLD.branch_id OR NEW.branch_type IS DISTINCT FROM OLD.branch_type OR NEW.version<=OLD.version THEN
  RAISE EXCEPTION 'Attendance settings identity or revision cannot be changed' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END;
$$;
CREATE TRIGGER attendance_settings_guard BEFORE UPDATE OR DELETE ON attendance_settings FOR EACH ROW EXECUTE FUNCTION attendance_settings_protect();
CREATE FUNCTION attendance_roster_protect() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Attendance roster must be retained' USING ERRCODE='23514'; END IF;
 IF NEW.business_date < (clock_timestamp() AT TIME ZONE 'Asia/Kolkata')::date THEN
  RAISE EXCEPTION 'Elapsed roster cannot be changed' USING ERRCODE='23514';
 END IF;
 IF TG_OP='UPDATE' AND (NEW.employee_id IS DISTINCT FROM OLD.employee_id OR NEW.business_date IS DISTINCT FROM OLD.business_date OR NEW.branch_id IS DISTINCT FROM OLD.branch_id OR NEW.branch_type IS DISTINCT FROM OLD.branch_type OR NEW.version<=OLD.version) THEN
  RAISE EXCEPTION 'Attendance roster identity or revision cannot be changed' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END;
$$;
CREATE TRIGGER attendance_roster_guard BEFORE INSERT OR UPDATE OR DELETE ON attendance_roster FOR EACH ROW EXECUTE FUNCTION attendance_roster_protect();
CREATE FUNCTION attendance_immutable_history() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
 RAISE EXCEPTION 'Attendance operation and audit history are immutable' USING ERRCODE='23514';
END;
$$;
CREATE TRIGGER attendance_operation_guard BEFORE UPDATE OR DELETE ON attendance_operation FOR EACH ROW EXECUTE FUNCTION attendance_immutable_history();
CREATE TRIGGER attendance_audit_guard BEFORE UPDATE OR DELETE ON attendance_audit FOR EACH ROW EXECUTE FUNCTION attendance_immutable_history();
`);}
export async function down(){throw new Error('Attendance setup rollback requires approved backup and recovery.');}
