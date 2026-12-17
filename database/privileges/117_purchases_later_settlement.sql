-- Candidate read grant only. Do not enable posting until verified financial rules,
-- exact owner contract and symmetric return guards have been independently checked.
BEGIN;
DO $$ BEGIN
 IF current_user <> 'beaha_migrator' OR pg_has_role('beaha_app','beaha_migrator','MEMBER') OR pg_has_role('beaha_app','beaha_operator','MEMBER')
 OR NOT EXISTS(SELECT FROM pg_roles WHERE rolname='beaha_app' AND NOT(rolsuper OR rolcreaterole OR rolcreatedb OR rolreplication OR rolbypassrls))
 THEN RAISE EXCEPTION 'Restricted application role required'; END IF;
END $$;
REVOKE ALL ON purchases_later_settlement FROM PUBLIC,beaha_app;
GRANT SELECT ON purchases_later_settlement TO beaha_app;
COMMIT;
