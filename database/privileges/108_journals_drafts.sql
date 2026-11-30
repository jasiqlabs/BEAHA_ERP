-- BE20 US001: apply after ordered migration 108 and activation review.
BEGIN;
DO $$ BEGIN
 IF current_user<>'beaha_migrator' OR pg_has_role('beaha_app','beaha_migrator','MEMBER') OR pg_has_role('beaha_app','beaha_operator','MEMBER') OR NOT EXISTS(SELECT FROM pg_roles WHERE rolname='beaha_app' AND NOT(rolsuper OR rolcreaterole OR rolcreatedb OR rolreplication OR rolbypassrls)) THEN RAISE EXCEPTION 'Restricted application role required'; END IF;
END $$;
REVOKE ALL ON journals_account,journals_document,journals_line,journals_audit,journals_operation FROM PUBLIC,beaha_app;
REVOKE ALL ON SEQUENCE journals_number_seq FROM PUBLIC,beaha_app;
GRANT SELECT ON journals_account,journals_document,journals_line,journals_audit,journals_operation TO beaha_app;
GRANT INSERT(id,code,name) ON journals_account TO beaha_app;
GRANT UPDATE(code,name,active,version,updated_at) ON journals_account TO beaha_app;
GRANT INSERT(id,branch_id,reference_date,narration,created_by) ON journals_document TO beaha_app;
GRANT UPDATE(reference_date,narration,version,updated_at) ON journals_document TO beaha_app;
GRANT INSERT(id,journal_id,ordinal,account_id,debit_minor,credit_minor,tag) ON journals_line TO beaha_app;
GRANT DELETE ON journals_line TO beaha_app;
GRANT INSERT(id,actor_id,branch_id,action,target_kind,target_ref,version,request_key,redacted_changes) ON journals_audit TO beaha_app;
GRANT INSERT(actor_id,action_key,request_key,branch_id,digest,result_kind,result_ref,result_version,additional_edit) ON journals_operation TO beaha_app;
COMMIT;
