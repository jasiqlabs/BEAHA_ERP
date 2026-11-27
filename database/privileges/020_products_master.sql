-- BE-05 US-001: apply only as authorized migration owner after 020.
BEGIN;
DO $$ BEGIN
 IF current_user <> 'beaha_migrator' OR pg_has_role('beaha_app','beaha_migrator','MEMBER') OR pg_has_role('beaha_app','beaha_operator','MEMBER')
 OR NOT EXISTS (SELECT FROM pg_roles WHERE rolname='beaha_app' AND NOT(rolsuper OR rolcreaterole OR rolcreatedb OR rolreplication OR rolbypassrls))
 THEN RAISE EXCEPTION 'Restricted application role required'; END IF;
END $$;
REVOKE ALL ON products_brand,products_group,products_category,products_tag,products_unit,products_family,products_family_tag,products_family_unit,products_sku,products_operation,products_audit FROM PUBLIC;
GRANT SELECT ON products_brand,products_group,products_category,products_tag,products_unit,products_family,products_family_tag,products_family_unit,products_sku,products_operation,products_audit TO beaha_app;
GRANT INSERT(id,name) ON products_brand TO beaha_app;
GRANT UPDATE(name,active,version,updated_at) ON products_brand TO beaha_app;
GRANT INSERT(id,name) ON products_group TO beaha_app;
GRANT UPDATE(name,active,version,updated_at) ON products_group TO beaha_app;
GRANT INSERT(id,name) ON products_category TO beaha_app;
GRANT UPDATE(name,active,version,updated_at) ON products_category TO beaha_app;
GRANT INSERT(id,name) ON products_tag TO beaha_app;
GRANT UPDATE(name,active,version,updated_at) ON products_tag TO beaha_app;
GRANT INSERT(id,name,abbreviation) ON products_unit TO beaha_app;
GRANT UPDATE(name,abbreviation,active,version,updated_at) ON products_unit TO beaha_app;
GRANT INSERT(id,name,kind,brand_id,group_id,category_id,base_unit_id,serialized,hsn,description) ON products_family TO beaha_app;
GRANT UPDATE(name,kind,brand_id,group_id,category_id,base_unit_id,serialized,hsn,description,active,version,updated_at) ON products_family TO beaha_app;
GRANT INSERT(family_id,tag_id) ON products_family_tag TO beaha_app;
GRANT DELETE ON products_family_tag TO beaha_app;
GRANT INSERT(family_id,unit_id,numerator,denominator) ON products_family_unit TO beaha_app;
GRANT DELETE ON products_family_unit TO beaha_app;
GRANT INSERT(id,family_id,attributes,item_code,barcode,active) ON products_sku TO beaha_app;
GRANT UPDATE(attributes,item_code,barcode,active,version,updated_at) ON products_sku TO beaha_app;
GRANT INSERT(actor_id,action_key,request_key,context_id,digest,target_kind,target_ref,target_version) ON products_operation TO beaha_app;
GRANT INSERT(id,actor_id,action_key,target_kind,target_ref,context_id,request_key,safe_changes) ON products_audit TO beaha_app;
COMMIT;
