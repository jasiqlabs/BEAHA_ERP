// BE-04 US-002 private file stage and immutable daily mark.
export const config={transaction:true};
export async function up(knex){await knex.raw(String.raw`
CREATE TABLE attendance_file (
 id uuid PRIMARY KEY,
 actor_id uuid NOT NULL REFERENCES identity_users(id) ON DELETE RESTRICT,
 employee_id uuid NOT NULL REFERENCES employees_profile(id) ON DELETE RESTRICT,
 branch_id uuid NOT NULL,
 branch_type text NOT NULL DEFAULT 'BRANCH' CHECK(branch_type='BRANCH'),
 storage_ref uuid NOT NULL UNIQUE,
 sha256 bytea NOT NULL CHECK(octet_length(sha256)=32),
 content_type text NOT NULL CHECK(content_type IN ('image/jpeg','image/png')),
 byte_size integer NOT NULL CHECK(byte_size BETWEEN 1 AND 5242880),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 expires_at timestamptz NOT NULL,
 stored_at timestamptz,
 bound_at timestamptz,
 delete_claimed_at timestamptz,
 deleted_at timestamptz,
 UNIQUE(id,actor_id,employee_id,branch_id),
 FOREIGN KEY(branch_id,branch_type) REFERENCES locations_location(id,type) ON DELETE RESTRICT,
 CHECK(expires_at>created_at),
 CHECK(stored_at IS NULL OR (stored_at>=created_at AND stored_at<expires_at)),
 CHECK(bound_at IS NULL OR (stored_at IS NOT NULL AND bound_at>=stored_at AND bound_at<expires_at AND delete_claimed_at IS NULL)),
 CHECK(delete_claimed_at IS NULL OR delete_claimed_at>=expires_at),
 CHECK(deleted_at IS NULL OR (delete_claimed_at IS NOT NULL AND deleted_at>=delete_claimed_at))
);
CREATE INDEX attendance_file_expiry ON attendance_file(expires_at,id) WHERE bound_at IS NULL AND deleted_at IS NULL;
CREATE INDEX attendance_file_actor_stage ON attendance_file(actor_id,expires_at) WHERE bound_at IS NULL AND deleted_at IS NULL;
CREATE TABLE attendance_mark (
 id uuid PRIMARY KEY,
 employee_id uuid NOT NULL REFERENCES employees_profile(id) ON DELETE RESTRICT,
 branch_id uuid NOT NULL,
 branch_type text NOT NULL DEFAULT 'BRANCH' CHECK(branch_type='BRANCH'),
 business_date date NOT NULL,
 captured_at timestamptz NOT NULL,
 photo_id uuid NOT NULL UNIQUE,
 geofence_result text NOT NULL CHECK(geofence_result IN ('NOT_REQUIRED','WITHIN_RADIUS')),
 settings_version bigint CHECK(settings_version>0),
 roster_scheduled boolean,
 work_start_snapshot time,
 actor_id uuid NOT NULL REFERENCES identity_users(id) ON DELETE RESTRICT,
 UNIQUE(employee_id,business_date),
 FOREIGN KEY(branch_id,branch_type) REFERENCES locations_location(id,type) ON DELETE RESTRICT,
 FOREIGN KEY(photo_id,actor_id,employee_id,branch_id) REFERENCES attendance_file(id,actor_id,employee_id,branch_id) ON DELETE RESTRICT,
 CHECK(business_date=(captured_at AT TIME ZONE 'Asia/Kolkata')::date),
 CHECK(geofence_result<>'WITHIN_RADIUS' OR settings_version IS NOT NULL)
);
CREATE INDEX attendance_mark_scope ON attendance_mark(branch_id,business_date,employee_id);
CREATE TRIGGER attendance_mark_guard BEFORE UPDATE OR DELETE ON attendance_mark FOR EACH ROW EXECUTE FUNCTION attendance_immutable_history();
CREATE FUNCTION attendance_file_protect() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Attendance file metadata must be retained' USING ERRCODE='23514'; END IF;
 IF (NEW.id,NEW.actor_id,NEW.employee_id,NEW.branch_id,NEW.branch_type,NEW.storage_ref,NEW.sha256,NEW.content_type,NEW.byte_size,NEW.created_at,NEW.expires_at)
 IS DISTINCT FROM (OLD.id,OLD.actor_id,OLD.employee_id,OLD.branch_id,OLD.branch_type,OLD.storage_ref,OLD.sha256,OLD.content_type,OLD.byte_size,OLD.created_at,OLD.expires_at)
 OR (OLD.stored_at IS NOT NULL AND NEW.stored_at IS DISTINCT FROM OLD.stored_at)
 OR (OLD.bound_at IS NOT NULL AND NEW.bound_at IS DISTINCT FROM OLD.bound_at)
 OR (OLD.delete_claimed_at IS NOT NULL AND NEW.delete_claimed_at IS DISTINCT FROM OLD.delete_claimed_at)
 OR (OLD.deleted_at IS NOT NULL AND NEW.deleted_at IS DISTINCT FROM OLD.deleted_at)
 OR (OLD.delete_claimed_at IS NOT NULL AND NEW.stored_at IS DISTINCT FROM OLD.stored_at)
 THEN RAISE EXCEPTION 'Attendance file state is immutable' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END;
$$;
CREATE TRIGGER attendance_file_guard BEFORE UPDATE OR DELETE ON attendance_file FOR EACH ROW EXECUTE FUNCTION attendance_file_protect();
CREATE FUNCTION attendance_mark_file_check() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM attendance_file f WHERE f.id=NEW.photo_id AND f.actor_id=NEW.actor_id AND f.employee_id=NEW.employee_id AND f.branch_id=NEW.branch_id AND f.bound_at=NEW.captured_at AND f.stored_at IS NOT NULL AND f.delete_claimed_at IS NULL) THEN
  RAISE EXCEPTION 'Attendance requires a bound private selfie' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END;
$$;
CREATE TRIGGER attendance_mark_file_guard BEFORE INSERT ON attendance_mark FOR EACH ROW EXECUTE FUNCTION attendance_mark_file_check();
ALTER TABLE attendance_operation DROP CONSTRAINT attendance_operation_action_key_check, DROP CONSTRAINT attendance_operation_result_kind_check, DROP CONSTRAINT attendance_operation_check, ALTER COLUMN result_version DROP NOT NULL;
ALTER TABLE attendance_operation ADD CONSTRAINT attendance_operation_action_key_check CHECK(action_key IN ('attendance.settings.manage','attendance.roster.manage','attendance.own.mark')),
 ADD CONSTRAINT attendance_operation_result_kind_check CHECK(result_kind IN ('SETTINGS','ROSTER','MARK')),
 ADD CONSTRAINT attendance_operation_context_check CHECK(
 (result_kind='SETTINGS' AND action_key='attendance.settings.manage' AND result_ref=branch_id AND result_date IS NULL AND result_version IS NOT NULL) OR
 (result_kind='ROSTER' AND action_key='attendance.roster.manage' AND result_date IS NOT NULL AND result_version IS NOT NULL) OR
 (result_kind='MARK' AND action_key='attendance.own.mark' AND result_date IS NOT NULL AND result_version IS NULL));
ALTER TABLE attendance_audit DROP CONSTRAINT attendance_audit_event_key_check;
ALTER TABLE attendance_audit ADD CONSTRAINT attendance_audit_event_key_check CHECK(event_key IN ('attendance.settings.manage','attendance.roster.manage','attendance.own.mark'));
`);}
export async function down(){throw new Error('Attendance mark rollback requires approved backup and recovery.');}
