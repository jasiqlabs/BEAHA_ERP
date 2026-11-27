import test from 'node:test';
import assert from 'node:assert/strict';
import {roleStatusInput,assertRoleStatus} from '../src/modules/identity/identity-admin-policy.ts';
const input={active:false,expectedVersion:'1',expectedAssignmentRevision:'2',expectedAffectedCount:2,requestKey:'15c68f16-0b4c-43cb-8f5e-000000000001'};
const target={active:true,protected:false,version:'1',assignmentRevision:'2',assignedCount:2};
test('strict reviewed role status payload',()=>{
 assert.deepEqual(roleStatusInput(input),input);
 for(const count of [-1,1.2,'2',Number.NaN,Number.MAX_SAFE_INTEGER+1])assert.throws(()=>roleStatusInput({...input,expectedAffectedCount:count}));
 assert.throws(()=>roleStatusInput({...input,scope:'all'}));
});
test('role deactivation requires current version, membership and count',()=>{
 assert.doesNotThrow(()=>assertRoleStatus(target,input));
 assert.throws(()=>assertRoleStatus({...target,protected:true},input),/protected/);
 assert.throws(()=>assertRoleStatus({...target,version:'2'},input),/changed/);
 assert.throws(()=>assertRoleStatus({...target,assignmentRevision:'3'},input),/Assigned users have changed/);
 assert.throws(()=>assertRoleStatus({...target,assignedCount:3},input),/Assigned users have changed/);
});
test('reactivation is a distinct reviewed change, unchanged status is rejected',()=>{
 assert.doesNotThrow(()=>assertRoleStatus({...target,active:false},{...input,active:true}));
 assert.throws(()=>assertRoleStatus(target,{...input,active:true}),/already/);
});
