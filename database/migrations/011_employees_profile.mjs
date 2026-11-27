// BE-03 US-001 candidate: employee-owned profile, replay and immutable audit.
export const config={transaction:true};
export async function up(knex){await knex.raw(String.raw`
CREATE TABLE employees_profile (
 id uuid PRIMARY KEY,
 user_id uuid UNIQUE NOT NULL REFERENCES identity_users(id) ON DELETE RESTRICT,
 branch_id uuid NOT NULL,
 branch_type text NOT NULL DEFAULT 'BRANCH' CHECK(branch_type='BRANCH'),
 active boolean NOT NULL DEFAULT true,
 version bigint NOT NULL DEFAULT 1 CHECK(version>0),
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 created_by uuid NOT NULL REFERENCES identity_users(id) ON DELETE RESTRICT,
 FOREIGN KEY(branch_id,branch_type) REFERENCES locations_location(id,type) ON DELETE RESTRICT
);
CREATE INDEX employees_profile_scope ON employees_profile(branch_id,active,id);
CREATE TABLE employees_operation (
 actor_id uuid NOT NULL REFERENCES identity_users(id) ON DELETE RESTRICT,
 action_key text NOT NULL CHECK(action_key IN ('employees.create','employees.edit','employees.change_status')),
 request_key uuid NOT NULL,
 branch_id uuid NOT NULL REFERENCES locations_location(id) ON DELETE RESTRICT,
 original_branch_id uuid REFERENCES locations_location(id) ON DELETE RESTRICT,
 result_ref uuid NOT NULL REFERENCES employees_profile(id) ON DELETE RESTRICT,
 result_version bigint NOT NULL CHECK(result_version>0),
 digest bytea NOT NULL CHECK(octet_length(digest)=32),
 completed_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(actor_id,action_key,request_key)
);
CREATE TABLE employees_audit (
 id uuid PRIMARY KEY,
 actor_id uuid NOT NULL REFERENCES identity_users(id) ON DELETE RESTRICT,
 employee_id uuid NOT NULL REFERENCES employees_profile(id) ON DELETE RESTRICT,
 branch_id uuid NOT NULL REFERENCES locations_location(id) ON DELETE RESTRICT,
 event_key text NOT NULL CHECK(event_key IN ('employees.create','employees.edit','employees.change_status')),
 occurred_at timestamptz NOT NULL DEFAULT now(),
 request_key uuid NOT NULL,
 redacted_changes jsonb NOT NULL CHECK(jsonb_typeof(redacted_changes)='object')
);
CREATE INDEX employees_audit_profile_time ON employees_audit(employee_id,occurred_at DESC,id);
CREATE FUNCTION employees_protect_profile() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Employee profile history must be retained' USING ERRCODE='23514'; END IF;
 IF NEW.id IS DISTINCT FROM OLD.id OR NEW.user_id IS DISTINCT FROM OLD.user_id
 OR NEW.branch_type IS DISTINCT FROM OLD.branch_type OR NEW.created_at IS DISTINCT FROM OLD.created_at
 OR NEW.created_by IS DISTINCT FROM OLD.created_by OR NEW.version<=OLD.version THEN
   RAISE EXCEPTION 'Employee profile identity or revision cannot be changed' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END;
$$;
CREATE TRIGGER employees_profile_protect BEFORE UPDATE OR DELETE ON employees_profile FOR EACH ROW EXECUTE FUNCTION employees_protect_profile();
CREATE FUNCTION employees_immutable_history() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
 RAISE EXCEPTION 'Employee operation and audit history are immutable' USING ERRCODE='23514';
END;
$$;
CREATE TRIGGER employees_operation_protect BEFORE UPDATE OR DELETE ON employees_operation FOR EACH ROW EXECUTE FUNCTION employees_immutable_history();
CREATE TRIGGER employees_audit_protect BEFORE UPDATE OR DELETE ON employees_audit FOR EACH ROW EXECUTE FUNCTION employees_immutable_history();
`);}
export async function down(){throw new Error('Employee profile rollback requires approved backup and recovery.');}
