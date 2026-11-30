import test from 'node:test';
import assert from 'node:assert/strict';
import { EmployeeInputError, parseEmployeeCreate, parseEmployeePatch, parseEmployeeStatus } from '../src/modules/employees/employee-input.ts';
const userId = 'a0000000-0000-4000-8000-000000000001';
const branchId = 'a0000000-0000-4000-8000-000000000002';
const requestKey = 'a0000000-0000-4000-8000-000000000003';
const create = { userId, branchId, requestKey };
const patch = { branchId, expectedVersion: '1', requestKey };
const rejects = (fn, field) => assert.throws(fn, e => e instanceof EmployeeInputError && e.field === field && !e.message.includes('00000000'));
test('create accepts existing user, branch and operation references; normalizes case', () => {
  assert.deepEqual(parseEmployeeCreate({ userId: userId.toUpperCase(), branchId: branchId.toUpperCase(), requestKey: requestKey.toUpperCase() }), create);
});
test('reassignment accepts branch and exact positive decimal version', () => {
  assert.deepEqual(parseEmployeePatch(patch), patch);
  assert.equal(parseEmployeePatch({ ...patch, expectedVersion: '9223372036854775807' }).expectedVersion, '9223372036854775807');
});
test('create rejects identity provisioning, role and scope escalation fields', () => {
  for (const extra of [{ name: 'Example' }, { mobile: '0000000000' }, { roleId: userId }, { active: true }, { locationIds: [branchId] }, { employeePortalBindings: [] }, { actorId: userId }]) rejects(() => parseEmployeeCreate({ ...create, ...extra }), 'request');
});
test('reassignment cannot change user, identity, status or permissions', () => {
  for (const extra of [{ userId }, { active: false }, { mobile: '0000000000' }, { roleId: userId }, { allowedActions: [] }]) rejects(() => parseEmployeePatch({ ...patch, ...extra }), 'request');
});
test('both DTOs reject nonobjects and missing or unknown fields', () => {
  for (const body of [null, [], false, 'x', {}, { branchId, requestKey }]) {
    rejects(() => parseEmployeeCreate(body), 'request');
    rejects(() => parseEmployeePatch(body), 'request');
  }
  rejects(() => parseEmployeeCreate({ userId, branchId, unexpected: requestKey }), 'request');
});
test('rejects malformed or wrong-version identifiers without echoing them', () => {
  for (const value of ['', null, 123, [], '00000000-0000-0000-0000-000000000000', 'a0000000-0000-4000-7000-000000000001', ' ' + userId]) {
    rejects(() => parseEmployeeCreate({ ...create, userId: value }), 'userId');
    rejects(() => parseEmployeeCreate({ ...create, branchId: value }), 'branchId');
    rejects(() => parseEmployeePatch({ ...patch, requestKey: value }), 'requestKey');
  }
});
test('rejects numeric, zero, negative, fractional, noncanonical and overflowing versions', () => {
  for (const value of [1, null, '0', '-1', '01', '1.0', '1e3', ' 1', '9223372036854775808', '100000000000000000000000000000']) rejects(() => parseEmployeePatch({ ...patch, expectedVersion: value }), 'expectedVersion');
});
test('valid transport shape does not assert existence, permission or eligibility', () => {
  const unverified = 'a0000000-0000-4000-8000-000000000004';
  assert.deepEqual(parseEmployeeCreate({ ...create, userId: unverified }), { ...create, userId: unverified });
  assert.deepEqual(parseEmployeePatch({ ...patch, branchId: unverified }), { ...patch, branchId: unverified });
});

test('US003 profile status accepts only boolean status, version and request key',()=>{
 const requestKey='11111111-1111-4111-8111-111111111111';
 assert.deepEqual(parseEmployeeStatus({active:false,expectedVersion:'2',requestKey}),{active:false,expectedVersion:'2',requestKey});
 assert.deepEqual(parseEmployeeStatus({active:true,expectedVersion:'3',requestKey}),{active:true,expectedVersion:'3',requestKey});
 for(const body of [{active:'false',expectedVersion:'2',requestKey},{active:false,expectedVersion:'0',requestKey},{active:true,expectedVersion:'2',requestKey,roleId:requestKey},{active:true,expectedVersion:'2',requestKey,branchId:requestKey},{active:true,expectedVersion:'2'}])assert.throws(()=>parseEmployeeStatus(body),EmployeeInputError);
});

// BW04: the server resolves the workplace type, never a client-supplied type or grant.
test('workplace assignment keeps the existing reference contract and rejects a forged type',()=>{assert.deepEqual(parseEmployeeCreate(create),create);rejects(()=>parseEmployeeCreate({...create,branchType:'WAREHOUSE'}),'request');rejects(()=>parseEmployeePatch({...patch,locationType:'WAREHOUSE'}),'request');});
