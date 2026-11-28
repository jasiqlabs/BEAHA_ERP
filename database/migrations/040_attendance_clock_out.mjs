// BE04 US004: immutable clock-out linked to original mark and a distinct private selfie.
export const config={transaction:true};
export async function up(knex){await knex.raw(String.raw`
ALTER TABLE attendance_file ADD COLUMN intent text NOT NULL DEFAULT 'CLOCK_IN', ADD COLUMN clock_out_mark_id uuid REFERENCES attendance_mark(id) ON DELETE RESTRICT;
ALTER TABLE attendance_file ADD CONSTRAINT attendance_file_intent CHECK ((intent='CLOCK_IN' AND clock_out_mark_id IS NULL) OR (intent='CLOCK_OUT' AND clock_out_mark_id IS NOT NULL));
CREATE OR REPLACE FUNCTION attendance_file_protect() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Attendance file metadata must be retained' USING ERRCODE='23514'; END IF;
 IF (NEW.id,NEW.actor_id,NEW.employee_id,NEW.branch_id,NEW.branch_type,NEW.storage_ref,NEW.sha256,NEW.content_type,NEW.byte_size,NEW.created_at,NEW.expires_at,NEW.intent,NEW.clock_out_mark_id)
 IS DISTINCT FROM (OLD.id,OLD.actor_id,OLD.employee_id,OLD.branch_id,OLD.branch_type,OLD.storage_ref,OLD.sha256,OLD.content_type,OLD.byte_size,OLD.created_at,OLD.expires_at,OLD.intent,OLD.clock_out_mark_id)
 OR (OLD.stored_at IS NOT NULL AND NEW.stored_at IS DISTINCT FROM OLD.stored_at)
 OR (OLD.bound_at IS NOT NULL AND NEW.bound_at IS DISTINCT FROM OLD.bound_at)
 OR (OLD.delete_claimed_at IS NOT NULL AND NEW.delete_claimed_at IS DISTINCT FROM OLD.delete_claimed_at)
 OR (OLD.deleted_at IS NOT NULL AND NEW.deleted_at IS DISTINCT FROM OLD.deleted_at)
 OR (OLD.delete_claimed_at IS NOT NULL AND NEW.stored_at IS DISTINCT FROM OLD.stored_at)
 THEN RAISE EXCEPTION 'Attendance file state is immutable' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END;
$$;
CREATE OR REPLACE FUNCTION attendance_mark_file_check() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM attendance_file f WHERE f.id=NEW.photo_id AND f.actor_id=NEW.actor_id AND f.employee_id=NEW.employee_id AND f.branch_id=NEW.branch_id AND f.intent='CLOCK_IN' AND f.bound_at=NEW.captured_at AND f.stored_at IS NOT NULL AND f.delete_claimed_at IS NULL) THEN
  RAISE EXCEPTION 'Attendance requires a bound private selfie' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END;
$$;

CREATE FUNCTION attendance_file_clock_out_target() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
 IF NEW.intent='CLOCK_OUT' AND NOT EXISTS(SELECT 1 FROM attendance_mark m WHERE m.id=NEW.clock_out_mark_id AND m.employee_id=NEW.employee_id AND m.actor_id=NEW.actor_id AND m.branch_id=NEW.branch_id AND m.business_date=(NEW.created_at AT TIME ZONE 'Asia/Kolkata')::date) THEN
  RAISE EXCEPTION 'Clock-out requires your original clock-in' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER attendance_file_clock_out_target_guard BEFORE INSERT ON attendance_file FOR EACH ROW EXECUTE FUNCTION attendance_file_clock_out_target();
CREATE TABLE attendance_clock_out (
 mark_id uuid PRIMARY KEY REFERENCES attendance_mark(id) ON DELETE RESTRICT,
 employee_id uuid NOT NULL REFERENCES employees_profile(id) ON DELETE RESTRICT,
 branch_id uuid NOT NULL REFERENCES locations_location(id) ON DELETE RESTRICT,
 actor_id uuid NOT NULL REFERENCES identity_users(id) ON DELETE RESTRICT,
 business_date date NOT NULL,captured_at timestamptz NOT NULL,photo_id uuid NOT NULL UNIQUE,
 geofence_result text NOT NULL CHECK(geofence_result IN ('NOT_REQUIRED','WITHIN_RADIUS')),
 settings_version bigint CHECK(settings_version>0),
 FOREIGN KEY(photo_id,actor_id,employee_id,branch_id) REFERENCES attendance_file(id,actor_id,employee_id,branch_id) ON DELETE RESTRICT,
 CHECK(business_date=(captured_at AT TIME ZONE 'Asia/Kolkata')::date),
 CHECK(geofence_result<>'WITHIN_RADIUS' OR settings_version IS NOT NULL)
);
CREATE FUNCTION attendance_clock_out_validate() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM attendance_mark m WHERE m.id=NEW.mark_id AND m.employee_id=NEW.employee_id AND m.actor_id=NEW.actor_id AND m.branch_id=NEW.branch_id AND m.business_date=NEW.business_date AND m.captured_at<=NEW.captured_at) THEN
  RAISE EXCEPTION 'Clock-out requires your original clock-in' USING ERRCODE='23514';
 END IF;
 IF NOT EXISTS(SELECT 1 FROM attendance_file f WHERE f.id=NEW.photo_id AND f.actor_id=NEW.actor_id AND f.employee_id=NEW.employee_id AND f.branch_id=NEW.branch_id AND f.intent='CLOCK_OUT' AND f.clock_out_mark_id=NEW.mark_id AND f.bound_at=NEW.captured_at AND f.stored_at IS NOT NULL AND f.delete_claimed_at IS NULL AND f.deleted_at IS NULL) THEN
  RAISE EXCEPTION 'Clock-out requires a distinct bound private selfie' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER attendance_clock_out_insert_guard BEFORE INSERT ON attendance_clock_out FOR EACH ROW EXECUTE FUNCTION attendance_clock_out_validate();
CREATE TRIGGER attendance_clock_out_immutable BEFORE UPDATE OR DELETE ON attendance_clock_out FOR EACH ROW EXECUTE FUNCTION attendance_immutable_history();
ALTER TABLE attendance_operation DROP CONSTRAINT attendance_operation_action_key_check,DROP CONSTRAINT attendance_operation_result_kind_check,DROP CONSTRAINT attendance_operation_context_check;
ALTER TABLE attendance_operation ADD CONSTRAINT attendance_operation_action_key_check CHECK(action_key IN ('attendance.settings.manage','attendance.roster.manage','attendance.own.mark','attendance.own.clock_out')),
 ADD CONSTRAINT attendance_operation_result_kind_check CHECK(result_kind IN ('SETTINGS','ROSTER','MARK','CLOCK_OUT')),
 ADD CONSTRAINT attendance_operation_context_check CHECK(
 (result_kind='SETTINGS' AND action_key='attendance.settings.manage' AND result_ref=branch_id AND result_date IS NULL AND result_version IS NOT NULL) OR
 (result_kind='ROSTER' AND action_key='attendance.roster.manage' AND result_date IS NOT NULL AND result_version IS NOT NULL) OR
 (result_kind='MARK' AND action_key='attendance.own.mark' AND result_date IS NOT NULL AND result_version IS NULL) OR
 (result_kind='CLOCK_OUT' AND action_key='attendance.own.clock_out' AND result_date IS NOT NULL AND result_version IS NULL));
ALTER TABLE attendance_audit DROP CONSTRAINT attendance_audit_event_key_check;
ALTER TABLE attendance_audit ADD CONSTRAINT attendance_audit_event_key_check CHECK(event_key IN ('attendance.settings.manage','attendance.roster.manage','attendance.own.mark','attendance.own.clock_out'));
`);}
export async function down(){throw new Error('Clock-out rollback requires approved backup and recovery.');}
