-- Apply only as approved migration owner after 005.
BEGIN;
DO $$ BEGIN IF current_user <> 'beaha_migrator' OR pg_has_role('beaha_app','beaha_migrator','MEMBER') OR pg_has_role('beaha_app','beaha_operator','MEMBER') THEN RAISE EXCEPTION 'Restricted application role required'; END IF; END $$;
GRANT INSERT(id,name,name_key,description,active),UPDATE(name,name_key,description,version,updated_at) ON identity_roles TO beaha_app;
GRANT INSERT(role_id,action_key,granted_by),DELETE ON identity_role_actions TO beaha_app;
COMMIT;
