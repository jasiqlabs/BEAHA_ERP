import test from 'node:test';
import assert from 'node:assert/strict';
import {posSessionKey,resumeCustomerCreation} from '../src/modules/sales/pos-session.ts';
test('cart identity changes for another actor even at the same branch and policy revision',()=>{
 const key=posSessionKey('actor-a','branch-a','1');
 assert.equal(key,posSessionKey('actor-a','branch-a','1'));
 assert.notEqual(key,posSessionKey('actor-b','branch-a','1'));
 assert.notEqual(key,posSessionKey('actor-a','branch-b','1'));
 assert.notEqual(key,posSessionKey('actor-a','branch-a','2'));
});
test('revoked customer-create permission does not reopen a saved operation',()=>{
 let reads=0;const pending=()=>{reads++;return true;};
 assert.equal(resumeCustomerCreation(false,pending),false);assert.equal(reads,0);
 assert.equal(resumeCustomerCreation(true,pending),true);assert.equal(reads,1);
 assert.equal(resumeCustomerCreation(true,()=>false),false);
});
