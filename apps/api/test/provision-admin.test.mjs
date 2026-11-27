import test from 'node:test';
import assert from 'node:assert/strict';
import { provisionProtectedAdministrator } from '../src/modules/identity/provision-admin.ts';

// Unit-level transactional adapter double, NOT a PostgreSQL or concurrency test.
function database({ initialized = false, failAudit = false, failGuard = false } = {}) {
  const operations = [];
  const committed = [];
  const trx = (table) => {
    const builder = {
      where() { return builder; },
      whereNull() { return builder; },
      forUpdate() { operations.push('lock:' + table); return builder; },
      async first() {
        operations.push('read:' + table);
        return table === 'identity_security_guard'
          ? { bootstrapped_at: initialized ? 'already' : null, policy_version: '1' }
          : { id: 'synthetic-role' };
      },
      async insert(value) {
        operations.push('insert:' + table);
        if (table === 'identity_audit' && failAudit) throw new Error('synthetic fault');
        committed.push({ table, value });
      },
      async update(value) {
        operations.push('update:' + table);
        if (table === 'identity_security_guard' && failGuard) return 0;
        committed.push({ table, value });
        return 1;
      },
    };
    return builder;
  };
  trx.fn = { now: () => 'db-now' };
  trx.raw = (sql) => sql;
  const db = { async transaction(fn) {
    operations.push('begin');
    try {
      const result = await fn(trx);
      operations.push('commit');
      return result;
    } catch (e) {
      committed.length = 0;
      operations.push('rollback');
      throw e;
    }
  } };
  return { db, operations, committed };
}
test('operator locks guard before any read of the role and writes audit before guard completion', async () => {
  const f = database();
  assert.equal(await provisionProtectedAdministrator(f.db, 'Test Operator', '9876543210'), 'INITIALIZED');
  assert.deepEqual(f.operations, ['begin','lock:identity_security_guard','read:identity_security_guard','read:identity_roles','insert:identity_users','update:identity_roles','insert:identity_audit','update:identity_security_guard','commit']);
  assert.equal(f.committed[0].value.mobile_e164, '+919876543210');
  assert.equal(f.committed[1].value.assignment_revision, 'assignment_revision + 1');
  assert.equal(f.committed[2].value.policy_version, '2');
  assert.equal(f.committed[2].value.actor_id, null);
  assert.equal(JSON.parse(f.committed[2].value.changed_fields).mobile, '******3210');
  assert.ok(!JSON.stringify(f.committed[2]).includes('+919876543210'));
});
test('initialized guard returns without touching roles or writing', async () => {
  const f = database({ initialized: true });
  assert.equal(await provisionProtectedAdministrator(f.db, 'Test Operator', '9876543210'), 'ALREADY_INITIALIZED');
  assert.deepEqual(f.operations, ['begin','lock:identity_security_guard','read:identity_security_guard','commit']);
  assert.equal(f.committed.length, 0);
});
test('audit failure rejects the command rather than returning success', async () => {
  const f = database({ failAudit: true });
  await assert.rejects(provisionProtectedAdministrator(f.db, 'Test Operator', '9876543210'));
  assert.equal(f.operations.at(-1), 'rollback');
  assert.equal(f.committed.length, 0);
});
test('unexpected guard update count rejects the command', async () => {
  const f = database({ failGuard: true });
  await assert.rejects(provisionProtectedAdministrator(f.db, 'Test Operator', '9876543210'));
  assert.equal(f.operations.at(-1), 'rollback');
});
test('invalid input never starts the transaction', async () => {
  const f = database();
  await assert.rejects(provisionProtectedAdministrator(f.db, 'Test Operator', 'bad'));
  assert.deepEqual(f.operations, []);
});
