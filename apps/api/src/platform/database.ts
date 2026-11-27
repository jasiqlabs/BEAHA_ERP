import knex from 'knex';
import type { Knex } from 'knex';

export const DATABASE = Symbol('BEAHA_DATABASE');
export function createDatabase(connectionString: string, max = 8): Knex {
  return knex({
    client: 'pg',
    connection: { connectionString, statement_timeout: 3000, query_timeout: 4000 },
    pool: { min: 0, max },
    acquireConnectionTimeout: 5000,
  });
}

/** Technical readiness only. Never expose database names, roles or schema details to HTTP clients. */
export async function identityFoundationReady(db: Knex): Promise<boolean> {
  const result = await db.raw(`
    SELECT current_setting('server_version_num')::int AS version,
      NOT (r.rolsuper OR r.rolcreaterole OR r.rolcreatedb OR r.rolreplication OR r.rolbypassrls)
        AND NOT has_database_privilege(current_database(), 'CREATE')
        AND NOT has_schema_privilege('public', 'CREATE')
        AND NOT EXISTS (
          SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
          WHERE n.nspname = 'public' AND c.relname LIKE 'identity\\_%' ESCAPE '\\'
          AND (pg_has_role(c.relowner, 'MEMBER') OR has_table_privilege(c.oid, 'TRUNCATE'))
          AND c.relkind IN ('r','p')
        ) AS restricted,
      to_regclass('public.identity_roles') IS NOT NULL
        AND to_regclass('public.identity_users') IS NOT NULL
        AND to_regclass('public.identity_actions') IS NOT NULL
        AND to_regclass('public.identity_role_actions') IS NOT NULL
        AND to_regclass('public.identity_security_guard') IS NOT NULL
        AND to_regclass('public.identity_audit') IS NOT NULL AS schema_ready
    FROM pg_roles r WHERE r.rolname = current_user
  `);
  const row: unknown = result.rows?.[0];
  if (!row || typeof row !== 'object') return false;
  const info = row as Record<string, unknown>;
  if (typeof info.version !== 'number' || info.version < 170000 || info.version >= 180000 ||
      info.restricted !== true || info.schema_ready !== true) return false;
  const guard = await db('identity_security_guard').where({ id: 1 }).select('bootstrapped_at').first();
  return guard?.bootstrapped_at instanceof Date;
}
