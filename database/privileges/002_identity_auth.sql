-- US-002 candidate initial grants. Run only as authorized migration owner after 002 migration.
BEGIN;
DO $$
BEGIN
 IF current_user <> 'beaha_migrator' THEN RAISE EXCEPTION 'Run as authorized migration owner'; END IF;
 IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname='beaha_app' AND NOT (rolsuper OR rolcreaterole OR rolcreatedb OR rolreplication OR rolbypassrls))
 OR pg_has_role('beaha_app','beaha_migrator','MEMBER') OR pg_has_role('beaha_app','beaha_operator','MEMBER')
 THEN RAISE EXCEPTION 'Restricted application role required'; END IF;
END $$;
REVOKE ALL ON identity_otp_subject,identity_otp_challenges,identity_rate_windows,identity_sessions FROM PUBLIC;
GRANT SELECT ON identity_roles,identity_users,identity_actions,identity_role_actions TO beaha_app;
-- Row locks require UPDATE privilege on at least one column. No root bootstrap flag permission.
GRANT UPDATE (policy_version) ON identity_security_guard TO beaha_app;
GRANT UPDATE (updated_at) ON identity_users,identity_roles TO beaha_app;
GRANT SELECT,INSERT,UPDATE ON identity_otp_subject,identity_otp_challenges,identity_rate_windows,identity_sessions TO beaha_app;
-- Expired technical security records only, via reviewed bounded retention paths.
GRANT DELETE ON identity_otp_subject,identity_otp_challenges,identity_rate_windows,identity_sessions TO beaha_app;
COMMIT;
