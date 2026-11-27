import test from 'node:test';
import assert from 'node:assert/strict';
import {userStatusInput,assertUserStatus,nextVersion} from '../src/modules/identity/identity-admin-policy.ts';
const root={protected:true,active:true,roleActive:true,version:'1'};
const ordinary={...root,protected:false};
const status=(active,expectedVersion='1')=>({active,expectedVersion});
test('protected root and stale account status fail closed',()=>{
 assert.throws(()=>assertUserStatus(root,status(false)),/protected/);
 assert.throws(()=>assertUserStatus(ordinary,status(false,'2')),/changed/);
});
test('inactive role prevents activation, repeated status is not a mutation',()=>{
 assert.throws(()=>assertUserStatus({...ordinary,active:false,roleActive:false},status(true)),/active role/);
 assert.throws(()=>assertUserStatus(ordinary,status(true)),/already/);
 assert.doesNotThrow(()=>assertUserStatus(ordinary,status(false)));
 assert.doesNotThrow(()=>assertUserStatus({...ordinary,active:false},status(true)));
});
test('strict status input and monotonic version',()=>{
 const x={active:false,expectedVersion:'1',requestKey:'15c68f16-0b4c-43cb-8f5e-000000000001'};
 assert.deepEqual(userStatusInput(x),x);
 assert.throws(()=>userStatusInput({...x,active:'false'}));
 assert.throws(()=>userStatusInput({...x,roleId:'bad'}));
 assert.equal(nextVersion('1'),'2');
});
