-- BE-05 US-001: apply as migration owner after 021.
BEGIN;
DO $$ BEGIN
 IF current_user <> 'beaha_migrator' OR pg_has_role('beaha_app','beaha_migrator','MEMBER') OR pg_has_role('beaha_app','beaha_operator','MEMBER')
 OR NOT EXISTS (SELECT FROM pg_roles WHERE rolname='beaha_app' AND NOT(rolsuper OR rolcreaterole OR rolcreatedb OR rolreplication OR rolbypassrls))
 THEN RAISE EXCEPTION 'Restricted application role required'; END IF;
END $$;
REVOKE ALL ON products_image FROM PUBLIC;
GRANT SELECT ON products_image TO beaha_app;
GRANT INSERT(id,actor_id,storage_ref,sha256,content_type,byte_size,created_at,expires_at) ON products_image TO beaha_app;
GRANT UPDATE(stored_at,sku_id,bound_at,ordinal,delete_claimed_at,deleted_at) ON products_image TO beaha_app;
COMMIT;
