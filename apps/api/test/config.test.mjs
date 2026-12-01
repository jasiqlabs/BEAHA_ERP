import test from 'node:test';
import assert from 'node:assert/strict';
import { requireDatabaseUrl, requireNode24, loadApiConfig, ConfigError, requireMigrationRole } from '../src/platform/config.ts';
const sample = 'postgresql://fixture:synthetic@127.0.0.1/beaha_test_config';
test('config defaults to local bind with restricted app database only', () => {
  assert.deepEqual(loadApiConfig({ BEAHA_DATABASE_URL: sample }), { databaseUrl: sample, port: 3000, host: '127.0.0.1' });
});
test('rejects operator or migration connection in the application environment', () => {
  for (const key of ['BEAHA_OPERATOR_DATABASE_URL', 'BEAHA_MIGRATION_DATABASE_URL']) {
    assert.throws(() => loadApiConfig({ BEAHA_DATABASE_URL: sample, [key]: sample }), ConfigError);
  }
});
test('rejects invalid ports, bind addresses and connection strings without echoing secrets', () => {
  for (const port of ['0','65536','1e3','-1',' 3000']) assert.throws(() => loadApiConfig({ BEAHA_DATABASE_URL: sample, BEAHA_PORT: port }), ConfigError);
  assert.throws(() => loadApiConfig({ BEAHA_DATABASE_URL: sample, BEAHA_BIND_HOST: 'unapproved.test' }), ConfigError);
  for (const bad of [undefined,'https://secret.invalid','postgresql://host/','postgresql://x@y/db?host=other','postgresql://x@y/db#secret']) {
    assert.throws(() => requireDatabaseUrl(bad), e => e instanceof ConfigError && !e.message.includes('secret'));
  }
});
test('approved runtime version gate', () => {
  requireNode24('24.12.0');
  for (const version of ['22.16.0','25.1.0','24.1.0-rc.1']) assert.throws(() => requireNode24(version), ConfigError);
});

test('non-loopback connections require explicit hostname-verified TLS', () => {
  const remote = 'postgresql://fixture:synthetic@db.example.test/beaha_test_config';
  for (const suffix of ['', '?sslmode=disable', '?sslmode=require', '?sslmode=verify-full&sslmode=disable']) assert.throws(() => requireDatabaseUrl(remote + suffix), ConfigError);
  assert.equal(requireDatabaseUrl(remote + '?sslmode=verify-full'), remote + '?sslmode=verify-full');
  assert.equal(requireDatabaseUrl(sample + '?sslmode=disable'), sample + '?sslmode=disable');
});
test('migration role preflight accepts only the server-reported authorized role', () => {
  assert.doesNotThrow(() => requireMigrationRole('beaha_migrator'));
  for (const role of ['beaha_app','beaha_operator','neondb_owner','postgres','BEAHA_MIGRATOR',undefined,null,{}]) {
    assert.throws(() => requireMigrationRole(role), e => e instanceof ConfigError && e.message === 'Use only the authorized migration database role.');
  }
});
