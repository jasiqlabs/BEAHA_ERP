import test from 'node:test';
import assert from 'node:assert/strict';
import { identityFoundationReady } from '../src/modules/identity/foundation-readiness.ts';

// Adapter double: exercises readiness decision logic, not PostgreSQL catalog SQL.
const migrations = ["001_identity_foundation.mjs","002_identity_auth.mjs","003_identity_users.mjs","004_identity_lifecycle.mjs","005_identity_roles.mjs","006_identity_role_status.mjs"];
function fixture({ version = 170001, restricted = true, schema = true, flagSafe = true,
  installed = migrations, bootstrapped = true } = {}) {
  const queries = [];
  let rawCount = 0;
  const db = (table) => {
    queries.push(table);
    const q = {
      where() { return q; }, whereIn() { return q; }, select() { return table === 'knex_migrations' ? Promise.resolve(installed.map(name => ({name}))) : q; },
      async first() {
        return { bootstrapped_at: bootstrapped ? new Date('2026-01-01T00:00:00Z') : null };
      },
    };
    return q;
  };
  db.raw = async () => {
    queries.push('raw');
    return { rows: [rawCount++ === 0 ? { version, restricted, schema_ready: schema } : { restricted: flagSafe }] };
  };
  return { db, queries };
}
test('readiness requires the approved schema, migration, restricted role and initialized guard', async () => {
  const f = fixture();
  assert.equal(await identityFoundationReady(f.db), true);
  assert.deepEqual(f.queries, ['raw','raw','knex_migrations','identity_security_guard']);
  assert.equal(await identityFoundationReady(fixture({version:170007}).db), true);
  assert.equal(await identityFoundationReady(fixture({version:180007}).db), true);
});
test('wrong PG version, elevated role and absent schema fail before accessing identity data', async () => {
  for (const options of [{version:160010},{version:190001},{restricted:false},{schema:false}]) {
    const f = fixture(options);
    assert.equal(await identityFoundationReady(f.db), false);
    assert.deepEqual(f.queries, ['raw']);
  }
});
test('bootstrap flag update privilege is denied before reading migration or guard', async () => {
  const f = fixture({flagSafe:false});
  assert.equal(await identityFoundationReady(f.db), false);
  assert.deepEqual(f.queries, ['raw','raw']);
});
test('missing migration or initialization does not report ready', async () => {
  const f = fixture({installed:migrations.slice(0,5)});
  assert.equal(await identityFoundationReady(f.db), false);
  assert.deepEqual(f.queries, ['raw','raw','knex_migrations']);
  assert.equal(await identityFoundationReady(fixture({bootstrapped:false}).db), false);
});
