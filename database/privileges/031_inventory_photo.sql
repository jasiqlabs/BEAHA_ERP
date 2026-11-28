-- BE-07 private stage storage and transactional binding. No public photo route yet.
BEGIN;
DO $$ BEGIN
 IF current_user <> 'beaha_migrator' OR pg_has_role('beaha_app','beaha_migrator','MEMBER') OR pg_has_role('beaha_app','beaha_operator','MEMBER')
 OR NOT EXISTS (SELECT FROM pg_roles WHERE rolname='beaha_app' AND NOT(rolsuper OR rolcreaterole OR rolcreatedb OR rolreplication OR rolbypassrls))
 THEN RAISE EXCEPTION 'Restricted application role required'; END IF;
END $$;
REVOKE ALL ON inventory_photo FROM PUBLIC;
GRANT SELECT ON inventory_photo TO beaha_app;
GRANT INSERT(id,actor_id,location_id,storage_ref,sha256,content_type,byte_size,expires_at) ON inventory_photo TO beaha_app;
GRANT UPDATE(stored_at,unit_id,bound_at,current,delete_claimed_at,deleted_at) ON inventory_photo TO beaha_app;
COMMIT;
