import test from 'node:test';
import assert from 'node:assert/strict';
import {rebaseField,rebaseGrants,accessUnavailable,uncertainOtpRequest} from '../src/modules/identity/form-review.ts';
test('US-004-QA06: stale refresh preserves intentional fields, not old untouched values',()=>{
  assert.equal(rebaseField('old','old','new'),'new');
  assert.equal(rebaseField('old','intentional','new'),'intentional');
});
test('US-006-QA09 / US-007-QA02: stale role review keeps new server grants unless intentionally removed',()=>{
  assert.deepEqual(rebaseGrants(['a','b'],['a','c'],['a','b','d']),['a','c','d']);
  assert.deepEqual(rebaseGrants(['a'],['a'],['b']),['b']);
});
test('US-003-QA05 / US-004-QA05 / US-007-QA05: remove denied private forms, not correctable conflicts',()=>{
  for(const code of ['ACCESS_DENIED','NOT_FOUND','GRANT_EXCEEDS_ACCESS'])assert.equal(accessUnavailable({code}),true);
  for(const code of ['STALE_RECORD','STALE_MEMBERSHIP','CSRF_DENIED','INVALID_FIELD','DUPLICATE_MOBILE'])assert.equal(accessUnavailable({code}),false);
  assert.equal(accessUnavailable(null),false);
});
test('US-002-QA11/12: transport and 5xx cannot establish a code was not sent',()=>{
  for(const status of [undefined,0,500,503,504])assert.equal(uncertainOtpRequest(status),true);
  for(const status of [401,403,422,429])assert.equal(uncertainOtpRequest(status),false);
});
