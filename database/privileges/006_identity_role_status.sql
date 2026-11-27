-- Apply only as approved migration owner after 006.
BEGIN;
DO $$ BEGIN IF current_user <> 'beaha_migrator' OR pg_has_role('beaha_app','beaha_migrator','MEMBER') OR pg_has_role('beaha_app','beaha_operator','MEMBER') THEN RAISE EXCEPTION 'Restricted application role required'; END IF; END $$;
GRANT UPDATE(active,auth_epoch) ON identity_roles TO beaha_app;
COMMIT;
