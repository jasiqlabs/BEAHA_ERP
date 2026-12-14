// PAY-D02: additive, disabled by default; no backfill or historical roster writes.
export const config={transaction:true};
export async function up(knex){await knex.raw(String.raw`
ALTER TABLE attendance_payroll_policy ADD COLUMN automatic_roster boolean NOT NULL DEFAULT false;
CREATE FUNCTION attendance_freeze_automatic_calendar() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
DECLARE prior attendance_payroll_policy%ROWTYPE;
BEGIN
 SELECT * INTO prior FROM attendance_payroll_policy WHERE branch_id=NEW.branch_id AND period_start=NEW.period_start ORDER BY version DESC LIMIT 1;
 IF NEW.period_start <= (clock_timestamp() AT TIME ZONE 'Asia/Kolkata')::date THEN
  IF coalesce(prior.automatic_roster,false) THEN
   IF NOT NEW.automatic_roster OR NEW.weekly_off_days IS DISTINCT FROM prior.weekly_off_days OR NEW.holidays IS DISTINCT FROM prior.holidays THEN
    RAISE EXCEPTION 'Automatic scheduling calendar is locked' USING ERRCODE='23514', CONSTRAINT='attendance_automatic_calendar_locked';
   END IF;
  ELSIF NEW.automatic_roster THEN
   RAISE EXCEPTION 'Automatic scheduling requires a future full month' USING ERRCODE='23514', CONSTRAINT='attendance_automatic_calendar_locked';
  END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER attendance_automatic_calendar_guard BEFORE INSERT ON attendance_payroll_policy FOR EACH ROW EXECUTE FUNCTION attendance_freeze_automatic_calendar();

-- Employee owner: dated active assignment from immutable lifecycle and portal audit.
-- No current mutable assignment or future revision can substitute for historical evidence.
CREATE FUNCTION employees_schedule_evidence(p_employee uuid,p_day date)
RETURNS TABLE(workplace_id uuid,employee_start time) LANGUAGE sql STABLE SET search_path=pg_catalog,public AS $$
 WITH cutoff AS (
  SELECT least(statement_timestamp(),(p_day+1)::timestamp AT TIME ZONE 'Asia/Kolkata') AS instant,
         p_day::timestamp AT TIME ZONE 'Asia/Kolkata' AS day_start
 ), profile AS (
  SELECT p.id,p.version,p.created_at,p.user_id FROM employees_profile p WHERE p.id=p_employee
 ), lifecycle AS (
  SELECT e.* FROM employees_audit e JOIN profile p ON p.id=e.employee_id
  WHERE e.event_key IN ('employees.create','employees.edit','employees.change_status')
 ), verified AS (
  SELECT p.id FROM profile p JOIN lifecycle e ON e.employee_id=p.id GROUP BY p.id,p.version,p.created_at
  HAVING count(*)=p.version AND count(DISTINCT e.occurred_at)=count(*) AND count(*) FILTER(WHERE e.event_key='employees.create')=1
   AND min(e.occurred_at)=p.created_at AND min(e.occurred_at) FILTER(WHERE e.event_key='employees.create')=p.created_at
   AND bool_and(coalesce(CASE e.event_key WHEN 'employees.create' THEN e.redacted_changes->>'event'='created'
    WHEN 'employees.edit' THEN e.redacted_changes->>'event' IN ('profile_updated','reassigned')
    WHEN 'employees.change_status' THEN e.redacted_changes->>'event'='status_changed'
     AND jsonb_typeof(e.redacted_changes->'active'->'before')='boolean'
     AND jsonb_typeof(e.redacted_changes->'active'->'after')='boolean'
     AND e.redacted_changes->'active'->'before'<>e.redacted_changes->'active'->'after'
    ELSE false END,false))
 ), assignment AS (
  SELECT e.branch_id,e.occurred_at FROM lifecycle e,cutoff c WHERE e.occurred_at<c.instant ORDER BY e.occurred_at DESC,e.id DESC LIMIT 1
 ), active AS (
  SELECT (e.redacted_changes->'active'->>'after')::boolean AS enabled FROM lifecycle e,cutoff c
  WHERE e.event_key='employees.change_status' AND e.occurred_at<c.instant ORDER BY e.occurred_at DESC,e.id DESC LIMIT 1
 ), portal AS (
  SELECT e.event_key,e.branch_id,e.occurred_at FROM employees_audit e,cutoff c
  WHERE e.employee_id=p_employee AND e.event_key IN ('employees.portal.access','employees.portal.revoked') AND e.occurred_at<c.instant
  ORDER BY e.occurred_at DESC,e.id DESC LIMIT 1
 ), grant_baseline AS (
  SELECT e.branch_id,e.occurred_at FROM lifecycle e,cutoff c
  WHERE e.event_key IN ('employees.create','employees.edit') AND e.occurred_at<c.instant
  ORDER BY e.occurred_at DESC,e.id DESC LIMIT 1
 )
 SELECT a.branch_id, s.working_start
 FROM verified v JOIN profile pr ON pr.id=v.id CROSS JOIN assignment a CROSS JOIN cutoff c CROSS JOIN portal pe CROSS JOIN grant_baseline gb
 LEFT JOIN LATERAL (SELECT r.working_start,r.branch_id FROM employees_salary_revision r WHERE r.employee_id=v.id AND r.recorded_at<c.instant ORDER BY r.recorded_at DESC,r.profile_version DESC LIMIT 1) s ON s.branch_id=a.branch_id
 WHERE coalesce((SELECT enabled FROM active),true)
  AND pe.event_key='employees.portal.access' AND gb.branch_id=a.branch_id
  -- Assignment/portal binding verifies the original grant. New grant audit events retain exact IDs;
  -- older ambiguous grant changes fail closed rather than infer an absence from a name.
  AND coalesce((SELECT CASE WHEN jsonb_typeof(g.safe_changes->'addedRefs')='array' AND jsonb_typeof(g.safe_changes->'removedRefs')='array'
     THEN jsonb_exists(g.safe_changes->'addedRefs',a.branch_id::text) AND NOT (jsonb_exists(g.safe_changes->'removedRefs',a.branch_id::text)) ELSE false END
   FROM locations_audit g WHERE g.target_kind='GRANTS' AND g.target_ref=pr.user_id AND g.action_key='locations.assign_scope'
    AND g.occurred_at>greatest(gb.occurred_at,CASE WHEN pe.branch_id=a.branch_id THEN pe.occurred_at ELSE gb.occurred_at END) AND g.occurred_at<c.instant
    AND (jsonb_typeof(g.safe_changes->'addedRefs') IS DISTINCT FROM 'array' OR jsonb_typeof(g.safe_changes->'removedRefs') IS DISTINCT FROM 'array'
       OR jsonb_exists(g.safe_changes->'addedRefs',a.branch_id::text) OR jsonb_exists(g.safe_changes->'removedRefs',a.branch_id::text))
   ORDER BY g.occurred_at DESC,g.id DESC LIMIT 1),true)
  AND coalesce((SELECT (l.safe_changes->'active'->>'after')::boolean FROM locations_audit l
   WHERE l.target_kind='LOCATION' AND l.target_ref=a.branch_id AND l.action_key='locations.change_status' AND l.occurred_at<c.instant
    AND jsonb_typeof(l.safe_changes->'active'->'after')='boolean' ORDER BY l.occurred_at DESC,l.id DESC LIMIT 1),true)
  AND NOT EXISTS(SELECT 1 FROM lifecycle e WHERE e.occurred_at>=c.day_start AND e.occurred_at<c.instant AND (e.event_key='employees.change_status' OR e.redacted_changes->>'event'='reassigned'))
$$;

-- BE04 owner: a single calendar fact projection consumed by mark/history/roster/payroll.
-- A row with NULL scheduled is verified assignment but missing working start.
-- No returned row means no automatic evidence. Explicit marks/rosters are handled by callers.
CREATE FUNCTION attendance_calendar_day(p_employee uuid,p_day date,p_branch uuid)
RETURNS TABLE(branch_id uuid,scheduled boolean,start_time time) LANGUAGE sql STABLE SET search_path=pg_catalog,public AS $$
 WITH evidence AS (
  SELECT e.* FROM employees_schedule_evidence(p_employee,p_day) e
  WHERE p_branch IS NULL OR e.workplace_id=p_branch
 ), configured AS (
  SELECT e.*,p.weekly_off_days,p.holidays
  FROM evidence e
  JOIN LATERAL (SELECT q.automatic_roster,q.weekly_off_days,q.holidays FROM attendance_payroll_policy q
   WHERE q.branch_id=e.workplace_id AND q.period_start=date_trunc('month',p_day)::date ORDER BY q.version DESC LIMIT 1) p ON p.automatic_roster
 ), facts AS (
  SELECT e.workplace_id,
   extract(dow FROM p_day)::smallint=ANY(e.weekly_off_days) OR p_day=ANY(e.holidays) AS off_day,
   coalesce(e.employee_start,CASE WHEN w.start_text ~ '^(?:[01][0-9]|2[0-3]):[0-5][0-9](?::[0-5][0-9])?$' THEN w.start_text::time END) AS work_start
  FROM configured e
  LEFT JOIN LATERAL (
   SELECT a.safe_changes->>'workStart' AS start_text FROM attendance_audit a
   WHERE a.branch_id=e.workplace_id AND a.event_key='attendance.settings.manage' AND a.target_ref=e.workplace_id
    AND a.occurred_at<least(statement_timestamp(),(p_day+1)::timestamp AT TIME ZONE 'Asia/Kolkata')
   ORDER BY a.occurred_at DESC,a.id DESC LIMIT 1
  ) w ON true
 )
 SELECT f.workplace_id, CASE WHEN f.off_day THEN false WHEN f.work_start IS NOT NULL THEN true ELSE NULL END,
  CASE WHEN f.off_day THEN NULL::time ELSE f.work_start END FROM facts f
$$;
REVOKE ALL ON FUNCTION employees_schedule_evidence(uuid,date),attendance_calendar_day(uuid,date,uuid) FROM PUBLIC;
`);}
export async function down(){throw new Error('Automatic calendar history requires an approved forward repair or backup restore.');}
