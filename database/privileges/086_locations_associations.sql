-- BE02 US004: apply as migration owner after 086.
BEGIN;
DO $$ BEGIN
 IF current_user <> 'beaha_migrator' OR pg_has_role('beaha_app','beaha_migrator','MEMBER') OR pg_has_role('beaha_app','beaha_operator','MEMBER')
 OR NOT EXISTS (SELECT FROM pg_roles WHERE rolname='beaha_app' AND NOT(rolsuper OR rolcreaterole OR rolcreatedb OR rolreplication OR rolbypassrls))
 THEN RAISE EXCEPTION 'Restricted application role required'; END IF;
END $$;
REVOKE ALL ON locations_warehouse_association FROM PUBLIC;
GRANT SELECT ON locations_warehouse_association TO beaha_app;
GRANT INSERT(branch_id,warehouse_id,linked) ON locations_warehouse_association TO beaha_app;
GRANT UPDATE(linked) ON locations_warehouse_association TO beaha_app;
COMMIT;
