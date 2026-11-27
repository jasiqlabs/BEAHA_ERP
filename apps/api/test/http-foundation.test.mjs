import test from 'node:test';
import assert from 'node:assert/strict';
import { safeHttpError, ApiFault } from '../src/platform/http-fault.ts';
import { denyUndeliveredLocationScope } from '../src/platform/location-scope.ts';
test('approved error envelope and safe fallback', () => {
  assert.deepEqual(safeHttpError(403), {status:403,body:{error:{code:'HTTP_403',message:'You do not have permission for this action.'}}});
  assert.deepEqual(safeHttpError(777), {status:500,body:{error:{code:'UNEXPECTED',message:'Something went wrong. Please try again later.'}}});
});
test('developer-defined error details preserve field and retry guidance', () => {
  const error = new ApiFault(429,{code:'WAIT',message:'Wait before trying again.',retryAfterSeconds:60});
  assert.equal(error.safe.retryAfterSeconds,60);
  assert.ok(Object.isFrozen(error.safe));
});
test('undelivered location scope is always denied', async () => {
  assert.equal(await denyUndeliveredLocationScope.permits({actorId:'synthetic',action:'inventory.view',locationId:'synthetic'}),false);
});
