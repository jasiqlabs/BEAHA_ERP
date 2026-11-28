-- BE-06 US-001: only bounded operational counter writes, no arbitrary delete.
BEGIN;
DO $$ BEGIN
 IF current_user <> 'beaha_migrator' OR pg_has_role('beaha_app','beaha_migrator','MEMBER') OR pg_has_role('beaha_app','beaha_operator','MEMBER')
 OR NOT EXISTS (SELECT FROM pg_roles WHERE rolname='beaha_app' AND NOT(rolsuper OR rolcreaterole OR rolcreatedb OR rolreplication OR rolbypassrls))
 THEN RAISE EXCEPTION 'Restricted application role required'; END IF;
END $$;
REVOKE ALL ON customers_lookup_window FROM PUBLIC;
GRANT SELECT ON customers_lookup_window TO beaha_app;
GRANT INSERT(scope_kind,scope_key,window_start,count) ON customers_lookup_window TO beaha_app;
GRANT UPDATE(window_start,count) ON customers_lookup_window TO beaha_app;
COMMIT;
