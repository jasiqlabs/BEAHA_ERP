-- BE20 US003: apply after ordered 108/109 grants and migration 110.
BEGIN;
DO $$ BEGIN
 IF current_user<>'beaha_migrator' OR pg_has_role('beaha_app','beaha_migrator','MEMBER') OR pg_has_role('beaha_app','beaha_operator','MEMBER') OR NOT EXISTS(SELECT FROM pg_roles WHERE rolname='beaha_app' AND NOT(rolsuper OR rolcreaterole OR rolcreatedb OR rolreplication OR rolbypassrls)) THEN RAISE EXCEPTION 'Restricted application role required'; END IF;
END $$;
GRANT INSERT(correction_of) ON journals_document TO beaha_app;
COMMIT;
