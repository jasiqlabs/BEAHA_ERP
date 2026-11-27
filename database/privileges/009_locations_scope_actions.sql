BEGIN;
DO $$ BEGIN
 IF current_user <> 'beaha_migrator' OR pg_has_role('beaha_app','beaha_migrator','MEMBER') OR pg_has_role('beaha_app','beaha_operator','MEMBER') THEN RAISE EXCEPTION 'Restricted application role required'; END IF;
END $$;
GRANT INSERT(user_id,version) ON locations_scope_revision TO beaha_app;
GRANT UPDATE(version,updated_at) ON locations_scope_revision TO beaha_app;
GRANT INSERT(user_id,location_id,granted_by) ON locations_user_grant TO beaha_app;
GRANT DELETE ON locations_user_grant TO beaha_app;
COMMIT;
