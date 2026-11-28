-- BE07 US002: only manual unit removal columns; immutable physical identity retained.
BEGIN;
DO $$ BEGIN
 IF current_user <> 'beaha_migrator' OR pg_has_role('beaha_app','beaha_migrator','MEMBER') OR pg_has_role('beaha_app','beaha_operator','MEMBER')
 OR NOT EXISTS (SELECT FROM pg_roles WHERE rolname='beaha_app' AND NOT(rolsuper OR rolcreaterole OR rolcreatedb OR rolreplication OR rolbypassrls))
 THEN RAISE EXCEPTION 'Restricted application role required'; END IF;
END $$;
GRANT UPDATE(state,unavailable_reason,version,updated_at) ON inventory_unit TO beaha_app;
COMMIT;
