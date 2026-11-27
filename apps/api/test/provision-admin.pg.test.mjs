import test from 'node:test';
import assert from 'node:assert/strict';
import knex from 'knex';
import { up } from '../../../database/migrations/001_identity_foundation.mjs';
import { provisionProtectedAdministrator } from '../src/modules/identity/provision-admin.ts';

// Explicitly opt in to a fresh, local disposable PostgreSQL 17 database.
// No schema/database drop, remote connection or production credential is allowed.
const url = process.env.BEAHA_TEST_DATABASE_URL;
const enabled = process.env.BEAHA_ALLOW_DISPOSABLE_DB_TEST === '1';
test('US-001 QA01/02: actual PostgreSQL foundation and protected setup', { skip: !enabled }, async () => {
  assert.ok(url, 'Supply an isolated test database URL.');
  const target = new URL(url);
  assert.ok(['postgresql:', 'postgres:'].includes(target.protocol));
  const loopback = ['localhost','127.0.0.1','[::1]'].includes(target.hostname);
  const neon = target.hostname.endsWith('.neon.tech') && target.search === '?sslmode=verify-full';
  assert.ok((loopback && target.search === '') || neon, 'Require a disposable loopback or verified Neon TLS test DB.');
  assert.match(target.pathname, /^\/beaha_test_[a-z0-9_]+$/);
  const db = knex({ client: 'pg', searchPath: ['public'], connection: url, pool: { min: 0, max: 4 }, acquireConnectionTimeout: 5000 });
  try {
    const version = await db.raw('SHOW server_version_num');
    assert.match(version.rows[0].server_version_num, /^(17|18)[0-9]{4}$/);
    const existing = await db.raw("SELECT count(*)::int AS n FROM pg_tables WHERE schemaname NOT IN ('pg_catalog','information_schema') AND schemaname NOT LIKE 'pg_%'");
    assert.equal(existing.rows[0].n, 0, 'Test requires a fresh disposable database.');
    await db.transaction(up);
    assert.equal((await db('identity_roles').count('* as n').first()).n, '12');
    assert.equal((await db('identity_actions').count('* as n').first()).n, '0');
    // Force an audit failure to prove atomic rollback, then remove only the test-owned trigger.
    await db.raw("CREATE FUNCTION beaha_test_reject_audit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'test audit fault'; END; $$");
    await db.raw("CREATE TRIGGER beaha_test_reject_audit BEFORE INSERT ON identity_audit FOR EACH ROW EXECUTE FUNCTION beaha_test_reject_audit()");
    try {
      await assert.rejects(provisionProtectedAdministrator(db, 'Test Operator', '9876543210'));
      assert.equal((await db('identity_users').count('* as n').first()).n, '0');
      assert.equal((await db('identity_security_guard').where({id:1}).first()).bootstrapped_at, null);
    } finally {
      await db.raw('DROP TRIGGER beaha_test_reject_audit ON identity_audit');
      await db.raw('DROP FUNCTION beaha_test_reject_audit()');
    }
    const outcomes = await Promise.all([
      provisionProtectedAdministrator(db, 'Test Operator A', '9876543210'),
      provisionProtectedAdministrator(db, 'Test Operator B', '9876543211')
    ]);
    assert.deepEqual(outcomes.sort(), ['ALREADY_INITIALIZED','INITIALIZED']);
    assert.equal(await provisionProtectedAdministrator(db, 'Test Operator C', '9876543212'), 'ALREADY_INITIALIZED');
    const root = await db('identity_users as u').join('identity_roles as r','r.id','u.role_id').where('r.protected',true).select('u.id','u.active').first();
    assert.ok(root.active);
    assert.equal((await db('identity_users').count('* as n').first()).n, '1');
    assert.equal((await db('identity_audit').where({event_key:'identity.bootstrap'}).count('* as n').first()).n, '1');
    await assert.rejects(db('identity_users').where({id:root.id}).update({active:false}));
    await assert.rejects(db('identity_roles').where({protected:true}).update({active:false}));
    await assert.rejects(db('identity_security_guard').where({id:1}).update({bootstrapped_at:null}));
    await assert.rejects(db('identity_audit').where({event_key:'identity.bootstrap'}).del());
    assert.equal((await db('identity_users').where({id:root.id}).first()).active, true);
  } finally {
    await db.destroy();
  }
});
