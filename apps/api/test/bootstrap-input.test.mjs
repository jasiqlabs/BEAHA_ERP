import test from 'node:test';
import assert from 'node:assert/strict';
import { validateBootstrapAdmin, BootstrapInputError } from '../src/modules/identity/bootstrap-input.ts';

test('normalizes national and international synthetic input', () => {
  assert.deepEqual(validateBootstrapAdmin('  Test Operator  ', '98765 43210'), { displayName: 'Test Operator', mobileE164: '+919876543210' });
  assert.equal(validateBootstrapAdmin('Test Operator', '+91 (98765) 43210').mobileE164, '+919876543210');
});
test('rejects invalid and ambiguous mobile input with no echoed value', () => {
  for (const input of [null, 9876543210, '', '1234567890', '+1 9876543210', '919876543210', '+91+9876543210', '98765x43210', '9876543210\n']) {
    assert.throws(() => validateBootstrapAdmin('Test Operator', input), error => error instanceof BootstrapInputError && error.message === 'Enter a valid Indian mobile number.');
  }
});
test('validates names without silently truncating', () => {
  for (const input of [null, '', '   ', 'a'.repeat(121), 'Test\u0000Operator']) assert.throws(() => validateBootstrapAdmin(input, '9876543210'), BootstrapInputError);
  assert.equal(validateBootstrapAdmin('a'.repeat(120), '9876543210').displayName.length, 120);
});
