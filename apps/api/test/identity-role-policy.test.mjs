import test from 'node:test';
import assert from 'node:assert/strict';
import {actionKeys,roleCreateInput,roleEditInput,assertRoleMutable,assertAssignmentRevision,assertCeiling} from '../src/modules/identity/identity-admin-policy.ts';
const k='15c68f16-0b4c-43cb-8f5e-000000000001',r='15c68f16-0b4c-43cb-8f5e-000000000002';
test('empty and copy role explicitly select grants; no implicit permission',()=>{
 assert.deepEqual(roleCreateInput({name:' QA role ',description:'Test',actionKeys:[],requestKey:k}).actionKeys,[]);
 const x=roleCreateInput({name:'Copy',description:'Test',copyFromRoleId:r,actionKeys:['identity.users.view'],requestKey:k});assert.deepEqual(x.actionKeys,['identity.users.view']);assert.equal(x.copyFromRoleId,r);
 assert.throws(()=>roleCreateInput({...x,protected:true}));assert.throws(()=>actionKeys(['identity.users.view','identity.users.view']));assert.throws(()=>actionKeys(['raw SQL']));
});
test('permission changes require reviewed membership revision',()=>{
 assert.throws(()=>roleEditInput({expectedVersion:'1',requestKey:k,actionKeys:[]}));
 assert.throws(()=>roleEditInput({expectedVersion:'1',requestKey:k,name:'QA',expectedAssignmentRevision:'2'}));
 assert.deepEqual(roleEditInput({expectedVersion:'1',requestKey:k,actionKeys:['identity.users.view'],expectedAssignmentRevision:'2'}).actionKeys,['identity.users.view']);
 assert.throws(()=>assertAssignmentRevision('3','2'),/Assigned users have changed/);
});
test('root and own role denied, ordinary different role allowed',()=>{
 assert.throws(()=>assertRoleMutable(k,{id:r,protected:true}),/protected/);
 assert.throws(()=>assertRoleMutable(k,{id:k,protected:false}),/permission/);
 assert.doesNotThrow(()=>assertRoleMutable(k,{id:r,protected:false}));
});
test('delegated role permission ceiling and sensitive grant denial',()=>{
 const actor={role:{protected:false},actions:['identity.users.view','identity.roles.manage_grants']};
 assert.doesNotThrow(()=>assertCeiling(actor,['identity.users.view']));
 assert.throws(()=>assertCeiling(actor,['identity.users.edit']));assert.throws(()=>assertCeiling(actor,['identity.roles.manage_grants'],['identity.roles.manage_grants']));
});
