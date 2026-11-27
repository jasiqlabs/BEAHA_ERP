-- US-001 initial least-privilege grants, reviewed candidate, NOT executed.
-- Run only by the authorized DBA/migration owner on a confirmed isolated BEAHA database.
-- The three distinct NO SUPERUSER/NO CREATEROLE/NO CREATEDB/NO REPLICATION roles
-- must already exist; never put credentials in this file. Roles must not inherit
-- other privileges; API/operator must not be migration owner or its members.
BEGIN;
DO $$
BEGIN
  IF current_user <> 'beaha_migrator' THEN
    RAISE EXCEPTION 'Run initial grants as the authorized migration owner';
  END IF;
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'beaha_operator' AND NOT (rolsuper OR rolcreaterole OR rolcreatedb OR rolreplication OR rolbypassrls))
     OR NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'beaha_app' AND NOT (rolsuper OR rolcreaterole OR rolcreatedb OR rolreplication OR rolbypassrls)) THEN
    RAISE EXCEPTION 'Create distinct restricted operator and API roles first';
  END IF;
  IF pg_has_role('beaha_app','beaha_migrator','MEMBER') OR pg_has_role('beaha_operator','beaha_migrator','MEMBER')
     OR pg_has_role('beaha_app','beaha_operator','MEMBER') OR pg_has_role('beaha_operator','beaha_app','MEMBER') THEN
    RAISE EXCEPTION 'Database role separation is required';
  END IF;
  IF has_schema_privilege('beaha_app','public','CREATE') OR has_schema_privilege('beaha_operator','public','CREATE')
     OR has_database_privilege('beaha_app',current_database(),'CREATE') OR has_database_privilege('beaha_operator',current_database(),'CREATE') THEN
    RAISE EXCEPTION 'Remove inherited schema/database creation privileges first';
  END IF;
END;
$$;
REVOKE ALL ON TABLE identity_roles, identity_users, identity_actions, identity_role_actions, identity_security_guard, identity_audit, knex_migrations, knex_migrations_lock FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO beaha_app, beaha_operator;
-- The first story exposes only technical readiness; later approved stories add precise grants.
GRANT SELECT ON identity_security_guard, knex_migrations TO beaha_app;
GRANT SELECT ON identity_roles, identity_users, identity_security_guard TO beaha_operator;
GRANT INSERT (id, display_name, mobile_e164, role_id, active) ON identity_users TO beaha_operator;
GRANT UPDATE (assignment_revision, updated_at) ON identity_roles TO beaha_operator;
GRANT INSERT (id, actor_id, event_key, target_kind, target_id, changed_fields, policy_version, correlation_digest) ON identity_audit TO beaha_operator;
GRANT UPDATE (bootstrapped_at, policy_version) ON identity_security_guard TO beaha_operator;
COMMIT;
