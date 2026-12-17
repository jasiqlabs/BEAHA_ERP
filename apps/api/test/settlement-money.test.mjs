import test from 'node:test';
import assert from 'node:assert/strict';
import { settlementBalance, reviewLaterPayment, SettlementMoneyError } from '../src/platform/settlement-money.ts';
const facts = Object.freeze({ issuePayableMinor: '3000000', issuePaidMinor: '2000000', expectedFinanceMinor: '0', laterNetMinor: '0' });
const code = expected => error => error instanceof SettlementMoneyError && error.code === expected;
test('original issue, partial and full later receipts reconcile without mutating issue facts', () => {
  const partial = reviewLaterPayment(facts, '600000');
  assert.equal(partial.before.partyOutstandingMinor, '1000000');
  assert.equal(partial.after.partyOutstandingMinor, '400000');
  assert.equal(partial.after.status, 'PARTIALLY_PAID');
  const full = reviewLaterPayment(partial.after, '400000');
  assert.equal(full.after.status, 'SETTLED');
  assert.equal(full.after.currentSettledMinor, '3000000');
  assert.equal(full.after.issuePaidMinor, '2000000');
  assert.equal(facts.laterNetMinor, '0');
});
test('unpaid, zero payable and originally fully paid invoices have exact statuses', () => {
  assert.equal(settlementBalance({ ...facts, issuePaidMinor: '0' }).status, 'UNPAID');
  assert.equal(settlementBalance({ ...facts, issuePayableMinor: '0', issuePaidMinor: '0' }).status, 'SETTLED');
  assert.equal(settlementBalance({ ...facts, issuePaidMinor: '3000000' }).status, 'SETTLED');
});
test('expected finance is not actual receipts or customer outstanding', () => {
  const result = settlementBalance({ ...facts, issuePaidMinor: '500000', expectedFinanceMinor: '2000000' });
  assert.equal(result.partyPayableMinor, '1000000');
  assert.equal(result.currentSettledMinor, '500000');
  assert.equal(result.partyOutstandingMinor, '500000');
  assert.equal(result.totalUnallocatedMinor, '2500000');
  assert.equal(reviewLaterPayment(result, '500000').after.totalUnallocatedMinor, '2000000');
});
test('one paise and bigint limit are exact without floating-point conversion', () => {
  const input = { ...facts, issuePayableMinor: '9223372036854775807', issuePaidMinor: '9223372036854775806' };
  assert.equal(reviewLaterPayment(input, '1').after.currentSettledMinor, '9223372036854775807');
});
test('invalid, zero and noncanonical payment inputs fail closed', () => {
  for (const value of ['0', '-1', '1.00', '01', ' 1', '1\n', '1e3', '9223372036854775808', 1, null, undefined, {}, '9'.repeat(1000)]) {
    assert.throws(() => reviewLaterPayment(facts, value), code('INVALID_AMOUNT'));
  }
});
test('overpayment and retry against latest settled facts are rejected', () => {
  assert.throws(() => reviewLaterPayment(facts, '1000001'), code('OVERPAYMENT'));
  const paid = reviewLaterPayment(facts, '1000000').after;
  assert.throws(() => reviewLaterPayment(paid, '1'), code('OVERPAYMENT'));
});
test('invalid or inconsistent verified facts are never clamped', () => {
  for (const change of [{ issuePaidMinor: '3000001' }, { expectedFinanceMinor: '3000001' }, { expectedFinanceMinor: '1000001' }, { laterNetMinor: '1000001' }, { laterNetMinor: '-1' }, { issuePayableMinor: '9223372036854775808' }, { issuePaidMinor: '1.2' }, { expectedFinanceMinor: undefined }]) {
    assert.throws(() => settlementBalance({ ...facts, ...change }), code('INCONSISTENT_BALANCE'));
  }
});
