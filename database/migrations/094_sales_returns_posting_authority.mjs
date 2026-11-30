// BE16 US002 exact-effect posting authority and delivered candidate actions.
export const config={transaction:true};
export async function up(knex){await knex.raw(String.raw`
DO $$ BEGIN
 IF EXISTS(SELECT FROM sales_returns_document) THEN RAISE EXCEPTION 'Existing return history requires reviewed posting evidence migration'; END IF;
END $$;
CREATE TABLE sales_returns_posting_authority (
 verification_ref varchar(64) PRIMARY KEY CHECK(verification_ref~'^[0-9a-f]{64}$'),
 original_sale_id uuid NOT NULL,policy_revision varchar(64) NOT NULL,
 branch_id uuid NOT NULL,branch_type text NOT NULL DEFAULT 'BRANCH' CHECK(branch_type='BRANCH'),
 actor_id uuid NOT NULL REFERENCES identity_users(id) ON DELETE RESTRICT,
 effect_digest varchar(64) NOT NULL UNIQUE CHECK(effect_digest~'^[0-9a-f]{64}$'),
 template_revision varchar(160) CHECK(template_revision IS NULL OR length(btrim(template_revision))>0),
 active boolean NOT NULL,created_at timestamptz NOT NULL DEFAULT clock_timestamp(),retired_at timestamptz,
 FOREIGN KEY(original_sale_id,policy_revision) REFERENCES sales_returns_verified_authority(original_sale_id,policy_revision) ON DELETE RESTRICT,
 FOREIGN KEY(branch_id,branch_type) REFERENCES locations_location(id,type) ON DELETE RESTRICT,
 UNIQUE(verification_ref,original_sale_id,branch_id,policy_revision),
 CHECK(active=(retired_at IS NULL))
);
CREATE TRIGGER sales_returns_posting_authority_guard BEFORE INSERT OR UPDATE OR DELETE ON sales_returns_posting_authority FOR EACH ROW EXECUTE FUNCTION sales_returns_verified_authority_protect();
ALTER TABLE sales_returns_document
 ADD COLUMN posting_verification_ref varchar(64) NOT NULL UNIQUE,
 ADD COLUMN posting_policy_revision varchar(64) NOT NULL,
 ADD FOREIGN KEY(posting_verification_ref,original_sale_id,branch_id,posting_policy_revision) REFERENCES sales_returns_posting_authority(verification_ref,original_sale_id,branch_id,policy_revision) ON DELETE RESTRICT,
 ADD CHECK((approved_return_policy_snapshot->>'postingVerificationRef'=posting_verification_ref AND approved_return_policy_snapshot->>'policyRevision'=posting_policy_revision) IS TRUE);
REVOKE ALL ON sales_returns_posting_authority FROM PUBLIC,beaha_app;
INSERT INTO identity_actions(action_key,label,module_key,feature_label,kind,delivered,scope_kind,sensitive) VALUES
('sales_returns.complete','Complete reviewed sales returns','sales_returns','Sales returns','action',true,'location',true),
('sales_returns.refund_record','Record authorized sales return refund','sales_returns','Sales returns','action',true,'location',true),
('sales_returns.credit_record','Record authorized sales return store credit','sales_returns','Sales returns','action',true,'location',true);
UPDATE identity_security_guard SET policy_version=policy_version+1 WHERE id=1;
`);}
export async function down(){throw new Error('Return posting authority recovery requires approved forward fix or restore.');}
