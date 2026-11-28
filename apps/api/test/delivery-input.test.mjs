import test from 'node:test';
import assert from 'node:assert/strict';
import {DeliveryInputError, deliveryTypeName, deliveryCustomerName, deliveryAddress, deliveryInstructions, deliveryDate} from '../src/modules/delivery/delivery-input.ts';
const fails = (fn, field) => assert.throws(fn, error => error instanceof DeliveryInputError && error.field === field);
test('valid booking date is a calendar date, not a timezone or past-date policy', () => {
  for (const date of ['2024-02-29', '2026-11-28', '2000-01-01', '9999-12-31']) assert.equal(deliveryDate(date), date);
  for (const date of [null, '', '0000-01-01', '2026-02-29', '2026-04-31', '2026-13-01', '2026-11-28T00:00:00Z', '2026-1-1', '2026-11-28 ']) fails(() => deliveryDate(date), 'deliveryDate');
});
test('delivery type and customer labels are required, bounded and preserve legitimate text', () => {
  assert.equal(deliveryTypeName('  Home delivery  '), 'Home delivery');
  assert.equal(deliveryCustomerName('  ग्राहक  '), 'ग्राहक');
  assert.equal(deliveryTypeName('x'.repeat(80)).length, 80);
  assert.equal(deliveryCustomerName('x'.repeat(120)).length, 120);
  for (const value of ['', '   ', null, 'x'.repeat(81), 'Door\nstep', 'Door\u0000step']) fails(() => deliveryTypeName(value), 'name');
  fails(() => deliveryCustomerName('x'.repeat(121)), 'customerName');
});
test('address is required, multiline and exactly bounded', () => {
  assert.equal(deliveryAddress('  Flat 2\r\nSecond floor  '), 'Flat 2\nSecond floor');
  assert.equal(deliveryAddress('x'.repeat(500)).length, 500);
  for (const value of [null, '', ' \r\n ', 'x'.repeat(501), 'Room\u0000A', 'Room\u0085A']) fails(() => deliveryAddress(value), 'address');
});
test('optional instructions are normalized without inventing placeholder data', () => {
  for (const value of [undefined, null, '', ' \n ']) assert.equal(deliveryInstructions(value), null);
  assert.equal(deliveryInstructions('  Call first\r\nRing bell  '), 'Call first\nRing bell');
  assert.equal(deliveryInstructions('x'.repeat(1000)).length, 1000);
  for (const value of [42, 'x'.repeat(1001), 'Call\u0000first']) fails(() => deliveryInstructions(value), 'instructions');
});
test('unicode code-point bounds agree with database character bounds', () => {
  assert.equal([...deliveryTypeName('📦'.repeat(80))].length, 80);
  fails(() => deliveryTypeName('📦'.repeat(81)), 'name');
  fails(() => deliveryCustomerName('\ud800'), 'customerName');
});
