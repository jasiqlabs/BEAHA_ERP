// Protected numbering evidence; no default policy, template or seller registration is seeded.
export const config={transaction:true};
export async function up(knex){await knex.raw(String.raw`
CREATE TABLE sales_verified_series_policy (
 policy_ref varchar(160) PRIMARY KEY CHECK(length(btrim(policy_ref))>0),
 registration_id uuid NOT NULL REFERENCES locations_registration(id) ON DELETE RESTRICT,
 legal_scope_key varchar(160) NOT NULL CHECK(legal_scope_key=registration_id::text),
 registration_version bigint NOT NULL CHECK(registration_version>0),
 financial_year_key varchar(16) NOT NULL CHECK(length(btrim(financial_year_key))>0),
 classification text NOT NULL CHECK(classification IN ('GST','LAWFUL_NON_GST')),
 series_key varchar(40) NOT NULL CHECK(series_key=btrim(series_key) AND length(series_key)>0),
 prefix varchar(40) NOT NULL CHECK(prefix=btrim(prefix) AND length(prefix)>0),
 initial_number bigint NOT NULL CHECK(initial_number>0),
 verification_ref varchar(160) NOT NULL CHECK(length(btrim(verification_ref))>0),
 template_revision varchar(160) NOT NULL CHECK(length(btrim(template_revision))>0),
 active boolean NOT NULL,
 UNIQUE(policy_ref,legal_scope_key,financial_year_key,classification,series_key,prefix)
);
CREATE UNIQUE INDEX sales_verified_series_current ON sales_verified_series_policy(legal_scope_key,registration_version,financial_year_key,classification,series_key) WHERE active;
ALTER TABLE sales_series ADD CONSTRAINT sales_series_verified_policy_fk FOREIGN KEY(approved_document_policy_ref,legal_scope_key,financial_year_key,classification,series_key,prefix) REFERENCES sales_verified_series_policy(policy_ref,legal_scope_key,financial_year_key,classification,series_key,prefix) ON DELETE RESTRICT;
CREATE FUNCTION sales_verified_series_protect() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Verified numbering evidence cannot be deleted' USING ERRCODE='23514'; END IF;
 IF TG_OP='UPDATE' THEN
  IF ROW(NEW.policy_ref,NEW.registration_id,NEW.legal_scope_key,NEW.registration_version,NEW.financial_year_key,NEW.classification,NEW.series_key,NEW.prefix,NEW.initial_number,NEW.verification_ref,NEW.template_revision)
   IS DISTINCT FROM ROW(OLD.policy_ref,OLD.registration_id,OLD.legal_scope_key,OLD.registration_version,OLD.financial_year_key,OLD.classification,OLD.series_key,OLD.prefix,OLD.initial_number,OLD.verification_ref,OLD.template_revision)
   OR NOT OLD.active OR NEW.active
  THEN RAISE EXCEPTION 'Verified policy facts are immutable; only retirement is permitted' USING ERRCODE='23514'; END IF;
 END IF;
 -- Serialize protected changes against the same identity guard held by application requests.
 UPDATE identity_security_guard SET policy_version=policy_version+1 WHERE id=1;
 IF NOT FOUND THEN RAISE EXCEPTION 'Identity policy guard is unavailable' USING ERRCODE='23514'; END IF;
 IF NEW.active AND NOT EXISTS(SELECT FROM locations_registration r WHERE r.id=NEW.registration_id AND r.active AND r.version=NEW.registration_version) THEN
  RAISE EXCEPTION 'Verified series requires current active registration evidence' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER sales_verified_series_protected BEFORE INSERT OR UPDATE OR DELETE ON sales_verified_series_policy FOR EACH ROW EXECUTE FUNCTION sales_verified_series_protect();
CREATE FUNCTION sales_series_verified_guard() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
DECLARE initial bigint;
BEGIN
 IF TG_OP='INSERT' AND NOT NEW.active THEN RAISE EXCEPTION 'New series requires verified active configuration' USING ERRCODE='23514'; END IF;
 IF NOT NEW.active THEN RETURN NEW; END IF;
 SELECT p.initial_number INTO initial FROM sales_verified_series_policy p JOIN locations_registration r ON r.id=p.registration_id AND r.active AND r.version=p.registration_version
 WHERE p.policy_ref=NEW.approved_document_policy_ref AND p.legal_scope_key=NEW.legal_scope_key AND p.financial_year_key=NEW.financial_year_key AND p.classification=NEW.classification AND p.series_key=NEW.series_key AND p.prefix=NEW.prefix AND p.active;
 IF NOT FOUND THEN RAISE EXCEPTION 'Verified current numbering policy required' USING ERRCODE='23514'; END IF;
 IF TG_OP='INSERT' AND NEW.next_number<>initial THEN RAISE EXCEPTION 'Initial counter must match verified numbering policy' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER sales_series_verified BEFORE INSERT OR UPDATE ON sales_series FOR EACH ROW EXECUTE FUNCTION sales_series_verified_guard();
CREATE FUNCTION sales_binding_verified_guard() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
 IF NOT EXISTS(SELECT FROM sales_series s JOIN sales_verified_series_policy p ON p.policy_ref=s.approved_document_policy_ref AND p.active JOIN locations_registration r ON r.id=p.registration_id AND r.active AND r.version=p.registration_version JOIN locations_location l ON l.id=NEW.location_id AND l.active AND l.type='BRANCH' AND l.registration_id=r.id WHERE s.id=NEW.series_id AND s.active AND s.legal_scope_key=NEW.legal_scope_key AND s.financial_year_key=NEW.financial_year_key AND s.classification=NEW.classification)
 THEN RAISE EXCEPTION 'Branch binding requires verified current registration and series' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER sales_binding_verified BEFORE INSERT OR UPDATE ON sales_series_binding FOR EACH ROW EXECUTE FUNCTION sales_binding_verified_guard();
`);}
export async function down(){throw new Error('Verified series rollback requires approved recovery.');}
