-- BE20 US002: apply after ordered 108 grants and migration 109.
BEGIN;
DO $$ BEGIN
 IF current_user<>'beaha_migrator' OR pg_has_role('beaha_app','beaha_migrator','MEMBER') OR pg_has_role('beaha_app','beaha_operator','MEMBER') OR NOT EXISTS(SELECT FROM pg_roles WHERE rolname='beaha_app' AND NOT(rolsuper OR rolcreaterole OR rolcreatedb OR rolreplication OR rolbypassrls)) THEN RAISE EXCEPTION 'Restricted application role required'; END IF;
END $$;
GRANT UPDATE(state,number,posted_by,posted_at) ON journals_document TO beaha_app;
GRANT UPDATE(account_code_snapshot,account_name_snapshot) ON journals_line TO beaha_app;
GRANT USAGE ON SEQUENCE journals_number_seq TO beaha_app;
COMMIT;
