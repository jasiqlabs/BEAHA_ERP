// BE-01 / US-001: operator command, never exposed over HTTP.
// Input JSON is supplied through a protected pipe, not CLI arguments.
import knex from 'knex';
import { provisionProtectedAdministrator } from '../modules/identity/provision-admin.ts';
import { BootstrapInputError } from '../modules/identity/bootstrap-input.ts';

async function readOperatorInput(): Promise<{ name: unknown; mobile: unknown }> {
  if (process.stdin.isTTY) throw new BootstrapInputError('Supply administrator input through a protected pipe.');
  const chunks: Buffer[] = [];
  let bytes = 0;
  for await (const chunk of process.stdin) {
    const b = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    bytes += b.length;
    if (bytes > 4096) throw new BootstrapInputError('Administrator input is too large.');
    chunks.push(b);
  }
  try {
    const value: unknown = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error();
    const record = value as Record<string, unknown>;
    if (Object.keys(record).some((key) => key !== 'name' && key !== 'mobile')) throw new Error();
    return { name: record.name, mobile: record.mobile };
  } catch {
    throw new BootstrapInputError('Supply valid administrator name and mobile input.');
  } finally {
    for (const chunk of chunks) chunk.fill(0);
  }
}

async function main() {
  const connection = process.env.BEAHA_OPERATOR_DATABASE_URL;
  if (!connection) throw new BootstrapInputError('Configure the authorized operator database connection.');
  const input = await readOperatorInput();
  const db = knex({ client: 'pg', connection, pool: { min: 0, max: 1 }, acquireConnectionTimeout: 10000 });
  try {
    const outcome = await provisionProtectedAdministrator(db, input.name, input.mobile);
    process.stdout.write(outcome === 'INITIALIZED' ? 'Protected administrator initialized.\n' : 'Administrator setup is already complete.\n');
  } finally {
    await db.destroy();
  }
}

main().catch((error: unknown) => {
  process.stderr.write(error instanceof BootstrapInputError ? error.message + '\n' :
    'Administrator setup could not be confirmed. Check the authorized database and retry setup safely.\n');
  process.exitCode = 1;
});
