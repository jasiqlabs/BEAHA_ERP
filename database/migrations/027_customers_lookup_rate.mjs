// BE-06 US-001: technical lookup admission counters, no customer PII.
export const config={transaction:true};
export async function up(knex){await knex.raw(String.raw`
CREATE TABLE customers_lookup_window (
 scope_kind text NOT NULL CHECK(scope_kind IN ('ACTOR','SOURCE')),
 scope_key varchar(36) NOT NULL,
 window_start timestamptz NOT NULL,
 count integer NOT NULL CHECK(count>0),
 PRIMARY KEY(scope_kind,scope_key),
 CONSTRAINT customers_lookup_scope_key CHECK(
   (scope_kind='ACTOR' AND scope_key ~ '^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$' AND count<=60)
   OR (scope_kind='SOURCE' AND scope_key ~ '^[0-9a-f]{4}$' AND count<=6000)
 )
);
`);}
export async function down(){throw new Error('Customer lookup counter rollback requires approved recovery.');}
