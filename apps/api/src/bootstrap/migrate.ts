import { fileURLToPath } from 'node:url';
import knex from 'knex';
import { requireNode24, requireDatabaseUrl, ConfigError, requireMigrationRole } from '../platform/config.ts';

async function main() {
  requireNode24(process.versions.node);
  if (process.env.BEAHA_DATABASE_URL || process.env.BEAHA_OPERATOR_DATABASE_URL) throw new ConfigError('Use only the authorized migration database connection.');
  const connection = requireDatabaseUrl(process.env.BEAHA_MIGRATION_DATABASE_URL);
  const connectionSettings = { connectionString: connection, lock_timeout: 5000, statement_timeout: 60000 };
  const db = knex({ client: 'pg', searchPath: ['public'], connection: connectionSettings, pool: { min: 0, max: 1 }, acquireConnectionTimeout: 10000 });
  try {
    const role = await db.raw('SELECT current_user AS migration_role');
    requireMigrationRole(role.rows[0]?.migration_role);
    const v = await db.raw('SHOW server_version_num');
    if (!/^(17|18)[0-9]{4}$/.test(String(v.rows[0]?.server_version_num))) {
      throw new ConfigError('Use the approved PostgreSQL 17+ database.');
    }
    await db.migrate.latest({
      directory: fileURLToPath(new URL('../../../../database/migrations/', import.meta.url)),
      loadExtensions: ['.mjs'],
    });
    process.stdout.write('Database migrations completed.\n');
  } finally {
    await db.destroy();
  }
}
main().catch((error: unknown) => {
  process.stderr.write(error instanceof ConfigError ? error.message + '\n' : 'Database migration failed. Review the protected database state before retrying.\n');
  process.exitCode = 1;
});
