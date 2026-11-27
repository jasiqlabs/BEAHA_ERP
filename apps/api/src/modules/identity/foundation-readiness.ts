import type { Knex } from 'knex';

const requiredMigrations = ["001_identity_foundation.mjs","002_identity_auth.mjs","003_identity_users.mjs","004_identity_lifecycle.mjs","005_identity_roles.mjs","006_identity_role_status.mjs"] as const;

/** Technical readiness only. Never expose database names, roles or schema details to HTTP clients. */
export async function identityFoundationReady(db: Knex): Promise<boolean> {
  const result = await db.raw(`
    SELECT current_setting('server_version_num')::int AS version,
      NOT (r.rolsuper OR r.rolcreaterole OR r.rolcreatedb OR r.rolreplication OR r.rolbypassrls)
        AND NOT has_database_privilege(current_database(), 'CREATE')
        AND NOT has_schema_privilege('public', 'CREATE')
        AND NOT EXISTS (
          SELECT 1 FROM pg_tables t WHERE t.schemaname = 'public' AND left(t.tablename, 9) = 'identity_'
          AND (pg_has_role(t.tableowner, 'MEMBER') OR has_table_privilege(format('%I.%I', t.schemaname, t.tablename), 'TRUNCATE'))
        ) AS restricted,
      to_regclass('public.identity_roles') IS NOT NULL
        AND to_regclass('public.identity_users') IS NOT NULL
        AND to_regclass('public.identity_actions') IS NOT NULL
        AND to_regclass('public.identity_role_actions') IS NOT NULL
        AND to_regclass('public.identity_security_guard') IS NOT NULL
        AND to_regclass('public.identity_audit') IS NOT NULL
        AND to_regclass('public.identity_otp_subject') IS NOT NULL
        AND to_regclass('public.identity_otp_challenges') IS NOT NULL
        AND to_regclass('public.identity_rate_windows') IS NOT NULL
        AND to_regclass('public.identity_sessions') IS NOT NULL
        AND to_regclass('public.identity_operations') IS NOT NULL
        AND to_regclass('public.knex_migrations') IS NOT NULL AS schema_ready
    FROM pg_roles r WHERE r.rolname = current_user
  `);
  const row: unknown = result.rows?.[0];
  if (!row || typeof row !== 'object') return false;
  const info = row as Record<string, unknown>;
  if (typeof info.version !== 'number' || info.version < 170000 || info.version >= 190000 ||
      info.restricted !== true || info.schema_ready !== true) return false;
  const rights = await db.raw("SELECT NOT has_column_privilege('public.identity_security_guard','bootstrapped_at','UPDATE') AS restricted");
  if (rights.rows?.[0]?.restricted !== true) return false;
  const installed = await db('knex_migrations').whereIn('name', [...requiredMigrations]).select('name');
  const names = new Set(installed.map(row => row.name));
  if (!requiredMigrations.every(name => names.has(name))) return false;
  const guard = await db('identity_security_guard').where({ id: 1 }).select('bootstrapped_at').first();
  return guard?.bootstrapped_at instanceof Date;
}
