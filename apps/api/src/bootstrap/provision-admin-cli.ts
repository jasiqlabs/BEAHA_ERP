// BE-01 / US-001: operator command, never exposed over HTTP.
// Input JSON is supplied through a protected pipe, not CLI arguments.
import knex from 'knex';
import { provisionProtectedAdministrator } from '../modules/identity/provision-admin.ts';
import { BootstrapInputError } from '../modules/identity/bootstrap-input.ts';
import { ConfigError, requireDatabaseUrl, requireNode24 } from '../platform/config.ts';

async function readOperatorInput(): Promise<{ name: unknown; mobile: unknown }> {
  if (process.stdin.isTTY) throw new BootstrapInputError('Supply administrator input through a protected pipe.');
  const chunks: Buffer[] = [];
  let bytes = 0;
  let combined: Buffer | undefined;
  try {
    for await (const chunk of process.stdin) {
      const b = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      chunks.push(b);
      bytes += b.length;
      if (bytes > 4096) throw new BootstrapInputError('Administrator input is too large.');
    }
    combined = Buffer.concat(chunks);
    const value: unknown = JSON.parse(combined.toString('utf8'));
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error();
    const record = value as Record<string, unknown>;
    if (Object.keys(record).some((key) => key !== 'name' && key !== 'mobile')) throw new Error();
    return { name: record.name, mobile: record.mobile };
  } catch (error) {
    if (error instanceof BootstrapInputError) throw error;
    throw new BootstrapInputError('Supply valid administrator name and mobile input.');
  } finally {
    combined?.fill(0);
    for (const chunk of chunks) chunk.fill(0);
  }
}

async function main() {
  requireNode24(process.versions.node);
  if (process.env.BEAHA_DATABASE_URL || process.env.BEAHA_MIGRATION_DATABASE_URL) throw new ConfigError('Use only the authorized operator database connection.');
  const connection = requireDatabaseUrl(process.env.BEAHA_OPERATOR_DATABASE_URL);
  const input = await readOperatorInput();
  const db = knex({ client: 'pg', searchPath: ['public'], connection, pool: { min: 0, max: 1 }, acquireConnectionTimeout: 10000 });
  try {
    const version = await db.raw('SHOW server_version_num');
    if (!/^(17|18)[0-9]{4}$/.test(String(version.rows[0]?.server_version_num))) throw new ConfigError('Use the approved PostgreSQL 17+ database.');
    const outcome = await provisionProtectedAdministrator(db, input.name, input.mobile);
    process.stdout.write(outcome === 'INITIALIZED' ? 'Protected administrator initialized.\n' : 'Administrator setup is already complete.\n');
  } finally {
    await db.destroy();
  }
}

main().catch((error: unknown) => {
  process.stderr.write(error instanceof BootstrapInputError || error instanceof ConfigError ? error.message + '\n' :
    'Administrator setup could not be confirmed. Check the authorized database and retry setup safely.\n');
  process.exitCode = 1;
});
