// BE-01 / US-001: identity-owned foundation. Knex runs this migration in a transaction.
// OTP, session and operation tables are introduced by their owning later BE-01 stories.
export const config = { transaction: true };

export async function up(knex) {
  await knex.raw(String.raw`
CREATE TABLE identity_roles (
  id uuid PRIMARY KEY,
  template_key text UNIQUE,
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 80 AND name = btrim(name)),
  name_key text NOT NULL UNIQUE CHECK (name_key = lower(btrim(name))),
  description text NOT NULL DEFAULT '' CHECK (char_length(description) <= 500),
  active boolean NOT NULL DEFAULT true,
  protected boolean NOT NULL DEFAULT false,
  version bigint NOT NULL DEFAULT 1 CHECK (version > 0),
  auth_epoch bigint NOT NULL DEFAULT 1 CHECK (auth_epoch > 0),
  assignment_revision bigint NOT NULL DEFAULT 1 CHECK (assignment_revision > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (NOT protected OR (active AND template_key IS NOT DISTINCT FROM 'master_admin')),
  CHECK (template_key IS DISTINCT FROM 'master_admin' OR (protected AND active))
);
CREATE UNIQUE INDEX identity_single_protected_role ON identity_roles (protected) WHERE protected;
CREATE INDEX identity_roles_status_name ON identity_roles (active, name_key, id);

CREATE TABLE identity_users (
  id uuid PRIMARY KEY,
  display_name text NOT NULL CHECK (char_length(display_name) BETWEEN 1 AND 120 AND display_name = btrim(display_name)),
  mobile_e164 text NOT NULL UNIQUE CHECK (mobile_e164 ~ '^[+]91[6-9][0-9]{9}$'),
  role_id uuid NOT NULL REFERENCES identity_roles(id) ON DELETE RESTRICT,
  active boolean NOT NULL DEFAULT true,
  security_version bigint NOT NULL DEFAULT 1 CHECK (security_version > 0),
  version bigint NOT NULL DEFAULT 1 CHECK (version > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX identity_users_role_active ON identity_users (role_id, active, display_name, id);
CREATE INDEX identity_users_active_name ON identity_users (active, display_name, id);
CREATE INDEX identity_users_name_search ON identity_users (lower(display_name) text_pattern_ops, id);

CREATE TABLE identity_actions (
  action_key text PRIMARY KEY,
  label text NOT NULL,
  module_key text NOT NULL CHECK (module_key <> ''),
  feature_label text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('view','create','edit','action','portal')),
  delivered boolean NOT NULL,
  scope_kind text NOT NULL CHECK (scope_kind IN ('organization','location','self')),
  sensitive boolean NOT NULL
);
CREATE TABLE identity_role_actions (
  role_id uuid NOT NULL REFERENCES identity_roles(id) ON DELETE RESTRICT,
  action_key text NOT NULL REFERENCES identity_actions(action_key) ON DELETE RESTRICT,
  granted_at timestamptz NOT NULL DEFAULT now(),
  granted_by uuid REFERENCES identity_users(id) ON DELETE RESTRICT,
  PRIMARY KEY (role_id, action_key)
);
CREATE INDEX identity_role_actions_reverse ON identity_role_actions (action_key, role_id);

CREATE TABLE identity_security_guard (
  id smallint PRIMARY KEY CHECK (id = 1),
  policy_version bigint NOT NULL DEFAULT 1 CHECK (policy_version > 0),
  bootstrapped_at timestamptz
);
INSERT INTO identity_security_guard (id) VALUES (1);

CREATE TABLE identity_audit (
  id uuid PRIMARY KEY,
  actor_id uuid REFERENCES identity_users(id) ON DELETE RESTRICT,
  event_key text NOT NULL,
  target_kind text NOT NULL,
  target_id uuid NOT NULL,
  occurred_at timestamptz NOT NULL DEFAULT now(),
  changed_fields jsonb NOT NULL CHECK (jsonb_typeof(changed_fields) = 'object'),
  policy_version bigint NOT NULL CHECK (policy_version > 0),
  correlation_digest text NOT NULL CHECK (correlation_digest ~ '^[0-9a-f]{64}$'),
  operation_key uuid
);
CREATE INDEX identity_audit_target_time ON identity_audit (target_kind, target_id, occurred_at DESC, id);

-- Initial approved role templates. No action is callable until its actual owner route is delivered.
INSERT INTO identity_roles (id, template_key, name, name_key, protected)
SELECT gen_random_uuid(), key, title, lower(title), key = 'master_admin'
FROM (VALUES
  ('master_admin','Master Admin'),
  ('admin_general_manager','Admin / General Manager'),
  ('branch_manager','Branch Manager'),
  ('cashier','Cashier'),
  ('sales_executive','Sales Executive'),
  ('warehouse_operator','Warehouse / Inventory Operator'),
  ('purchase_operator','Purchase Operator'),
  ('accountant','Accountant / Finance Executive'),
  ('customer_service','Customer Service Executive'),
  ('delivery_executive','Delivery Executive'),
  ('hr_attendance_admin','HR / Attendance Administrator'),
  ('employee','Employee')
) AS templates(key, title);

CREATE FUNCTION identity_guard_immutable() RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Identity guard cannot be removed' USING ERRCODE = '23514';
  END IF;
  IF NEW.id IS DISTINCT FROM OLD.id OR NEW.policy_version < OLD.policy_version
     OR (OLD.bootstrapped_at IS NOT NULL AND NEW.bootstrapped_at IS DISTINCT FROM OLD.bootstrapped_at) THEN
    RAISE EXCEPTION 'Identity guard cannot be reset' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER identity_guard_protect BEFORE UPDATE OR DELETE ON identity_security_guard
FOR EACH ROW EXECUTE FUNCTION identity_guard_immutable();

CREATE FUNCTION identity_protect_role() RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Roles must retain their history' USING ERRCODE = '23514';
  END IF;
  IF NEW.template_key IS DISTINCT FROM OLD.template_key OR NEW.protected IS DISTINCT FROM OLD.protected
     OR (OLD.protected AND (NEW.name IS DISTINCT FROM OLD.name OR NEW.name_key IS DISTINCT FROM OLD.name_key
         OR NEW.description IS DISTINCT FROM OLD.description OR NOT NEW.active)) THEN
    RAISE EXCEPTION 'Protected role or template identity cannot be changed' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER identity_role_protect BEFORE UPDATE OR DELETE ON identity_roles
FOR EACH ROW EXECUTE FUNCTION identity_protect_role();

CREATE FUNCTION identity_protect_user() RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
DECLARE
  old_root boolean;
  new_root boolean;
  initialized timestamptz;
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Accounts must retain their history' USING ERRCODE = '23514';
  END IF;
  SELECT protected INTO new_root FROM identity_roles WHERE id = NEW.role_id;
  IF TG_OP = 'UPDATE' THEN
    SELECT protected INTO old_root FROM identity_roles WHERE id = OLD.role_id;
    IF (old_root AND (NOT NEW.active OR NEW.role_id IS DISTINCT FROM OLD.role_id))
       OR (new_root AND NOT old_root) THEN
      RAISE EXCEPTION 'Protected administrator assignment cannot be changed' USING ERRCODE = '23514';
    END IF;
  ELSIF new_root THEN
    SELECT bootstrapped_at INTO initialized FROM identity_security_guard WHERE id = 1 FOR UPDATE;
    IF initialized IS NOT NULL OR NOT NEW.active THEN
      RAISE EXCEPTION 'Protected administrator setup is already complete or invalid' USING ERRCODE = '23514';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER identity_user_protect BEFORE INSERT OR UPDATE OR DELETE ON identity_users
FOR EACH ROW EXECUTE FUNCTION identity_protect_user();

-- Verify the invariant at commit, allowing the operator to create the root and set the guard atomically.
CREATE FUNCTION identity_assert_root() RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
DECLARE
  initialized timestamptz;
  roots bigint;
BEGIN
  SELECT bootstrapped_at INTO initialized FROM identity_security_guard WHERE id = 1 FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Identity guard missing' USING ERRCODE = '23514';
  END IF;
  SELECT count(*) INTO roots FROM identity_users u JOIN identity_roles r ON r.id = u.role_id
    WHERE u.active AND r.active AND r.protected;
  IF (initialized IS NULL AND roots <> 0) OR (initialized IS NOT NULL AND roots <> 1) THEN
    RAISE EXCEPTION 'Protected administrator invariant not satisfied' USING ERRCODE = '23514';
  END IF;
  RETURN NULL;
END;
$$;
CREATE CONSTRAINT TRIGGER identity_root_users AFTER INSERT OR UPDATE OR DELETE ON identity_users
DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION identity_assert_root();
CREATE CONSTRAINT TRIGGER identity_root_roles AFTER INSERT OR UPDATE OR DELETE ON identity_roles
DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION identity_assert_root();
CREATE CONSTRAINT TRIGGER identity_root_guard AFTER UPDATE ON identity_security_guard
DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION identity_assert_root();

CREATE FUNCTION identity_audit_immutable() RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
BEGIN
  RAISE EXCEPTION 'Audit records are immutable' USING ERRCODE = '23514';
END;
$$;
CREATE TRIGGER identity_audit_protect BEFORE UPDATE OR DELETE ON identity_audit
FOR EACH ROW EXECUTE FUNCTION identity_audit_immutable();
`);
}

// A rollback must never silently remove provisioned identities or audit history.
export async function down() {
  throw new Error('Identity foundation rollback requires an approved backup and recovery procedure.');
}
