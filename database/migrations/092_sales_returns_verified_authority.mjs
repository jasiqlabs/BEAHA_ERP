// BE16 protected exact-sale review authority. No verified evidence seeded.
export const config={transaction:true};
export async function up(knex){await knex.raw(String.raw`
CREATE TABLE sales_returns_verified_authority (
 original_sale_id uuid NOT NULL REFERENCES sales_document(id) ON DELETE RESTRICT,
 branch_id uuid NOT NULL, branch_type text NOT NULL DEFAULT 'BRANCH' CHECK(branch_type='BRANCH'),
 classification text NOT NULL CHECK(classification IN ('GST','LAWFUL_NON_GST')),
 policy_revision varchar(64) NOT NULL CHECK(policy_revision~'^[0-9a-f]{64}$'),
 verification_ref varchar(64) NOT NULL CHECK(verification_ref~'^[0-9a-f]{64}$'),
 source_digest varchar(64) NOT NULL CHECK(source_digest~'^[0-9a-f]{64}$'),
 document_rule text NOT NULL CHECK(document_rule IN ('ZERO_ORIGINAL_ROUNDING','CUMULATIVE_SIGNED_ROUNDING')),
 eligible_received_minor bigint NOT NULL CHECK(eligible_received_minor>=0),
 active boolean NOT NULL,created_at timestamptz NOT NULL DEFAULT clock_timestamp(),retired_at timestamptz,
 PRIMARY KEY(original_sale_id,policy_revision),
 FOREIGN KEY(branch_id,branch_type) REFERENCES locations_location(id,type) ON DELETE RESTRICT,
 CHECK(active=(retired_at IS NULL))
);
CREATE UNIQUE INDEX sales_returns_verified_authority_current ON sales_returns_verified_authority(original_sale_id) WHERE active;
CREATE FUNCTION sales_returns_verified_authority_protect() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
 IF current_user<>'beaha_migrator' OR TG_OP='DELETE' THEN RAISE EXCEPTION 'Return authority requires protected approval' USING ERRCODE='23514'; END IF;
 IF TG_OP='INSERT' THEN
  IF NOT NEW.active OR NEW.retired_at IS NOT NULL THEN RAISE EXCEPTION 'New verified return authority must be active' USING ERRCODE='23514'; END IF;
 ELSE
  IF NOT OLD.active OR NEW.active OR to_jsonb(NEW)-'active'-'retired_at' IS DISTINCT FROM to_jsonb(OLD)-'active'-'retired_at' THEN RAISE EXCEPTION 'Return authority history is immutable; only retirement is allowed' USING ERRCODE='23514'; END IF;
  NEW.retired_at=clock_timestamp();
 END IF;
 -- Protected operator locks the identity security guard before the authority row.
 UPDATE identity_security_guard SET policy_version=policy_version+1 WHERE id=1;
 IF NOT FOUND THEN RAISE EXCEPTION 'Identity policy guard is unavailable' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER sales_returns_verified_authority_guard BEFORE INSERT OR UPDATE OR DELETE ON sales_returns_verified_authority FOR EACH ROW EXECUTE FUNCTION sales_returns_verified_authority_protect();
REVOKE ALL ON sales_returns_verified_authority FROM PUBLIC,beaha_app;
`);}
export async function down(){throw new Error('Verified return authority recovery requires approved forward fix or restore.');}
