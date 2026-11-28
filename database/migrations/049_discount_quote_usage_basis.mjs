// BE10 US002: read-only authoritative usage basis for capped coupon quotes.
export const config={transaction:true};
export async function up(knex){await knex.raw(String.raw`
CREATE TABLE discounts_coupon_use (
 id uuid PRIMARY KEY,coupon_id uuid NOT NULL REFERENCES discounts_coupon(id) ON DELETE RESTRICT,
 coupon_version bigint NOT NULL CHECK(coupon_version>0),rule_id uuid NOT NULL,
 rule_revision bigint NOT NULL CHECK(rule_revision>0),source_sale_ref uuid NOT NULL UNIQUE,
 branch_id uuid NOT NULL REFERENCES locations_location(id) ON DELETE RESTRICT,
 actor_id uuid NOT NULL REFERENCES identity_users(id) ON DELETE RESTRICT,request_key uuid NOT NULL,
 quote_fingerprint text NOT NULL CHECK(quote_fingerprint ~ '^[0-9a-f]{64}$'),
 discount_minor bigint NOT NULL CHECK(discount_minor>0),occurred_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 FOREIGN KEY(rule_id,rule_revision) REFERENCES discounts_rule_revision(rule_id,revision) ON DELETE RESTRICT,
 UNIQUE(actor_id,request_key)
);
CREATE INDEX discounts_use_coupon_time ON discounts_coupon_use(coupon_id,occurred_at DESC,id DESC);
CREATE INDEX discounts_use_branch_time ON discounts_coupon_use(branch_id,occurred_at DESC,id DESC);
CREATE TRIGGER discounts_use_immutable BEFORE UPDATE OR DELETE ON discounts_coupon_use FOR EACH ROW EXECUTE FUNCTION discounts_immutable();
`);}
export async function down(){throw new Error('Discount usage rollback requires approved recovery.');}
