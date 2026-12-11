import test from 'node:test';
import assert from 'node:assert/strict';
import {A,objectFields,name,id,version,nextVersion,createInput,editInput,pageInput,queryActive,prefixPattern,mobilePrefix,cursorBinding,encodeCursor,decodeCursor,payloadDigest,assertSamePayload,assertCeiling,maskMobile} from '../src/modules/identity/identity-admin-policy.ts';
const uuid='15c68f16-0b4c-43cb-8f5e-34d40d9518af',role='6a6d6797-0a43-4d56-8413-fb243533a468',key=Buffer.alloc(32,4);
test('account input rejects unknown fields and future scope',()=>{
  const data={name:' Example ',mobile:'98765 43210',roleId:role,active:true,requestKey:uuid};
  assert.equal(createInput(data).mobile,'+919876543210');assert.equal(createInput(data).name,'Example');
  assert.throws(()=>createInput({...data,branchId:uuid}));assert.throws(()=>createInput({...data,active:'true'}));assert.throws(()=>createInput({...data,roleId:'bad'}));
});
test('edit version and identity confirmation have strict types',()=>{
  assert.equal(editInput({name:'New name',expectedVersion:'1',requestKey:uuid}).name,'New name');
  assert.throws(()=>editInput({active:false,expectedVersion:'1',requestKey:uuid}));assert.throws(()=>editInput({expectedVersion:'1',requestKey:uuid}));
  assert.throws(()=>editInput({mobile:'9876543210',identityChecked:'true',expectedVersion:'1',requestKey:uuid}));assert.throws(()=>version('9223372036854775808'));assert.throws(()=>nextVersion('9223372036854775807'));
});
test('bounded pagination and prefix escaping',()=>{
  assert.equal(pageInput({limit:'50'}).limit,50);assert.throws(()=>pageInput({limit:'51'}));assert.throws(()=>pageInput({limit:['1','2']}));
  assert.equal(queryActive('false'),false);assert.throws(()=>queryActive('1'));assert.equal(prefixPattern('a%b_c!d'),'a!%b!_c!!d%');assert.equal(mobilePrefix('9876'),'+919876');assert.equal(mobilePrefix('example'),undefined);
});
test('opaque cursor bound to actor, policy and filters; modified cursor rejected',()=>{
  const actor={user:{id:uuid},policyVersion:'1'},bind=cursorBinding(key,actor,'users',{search:'Example',limit:25});
  const value=encodeCursor(key,bind,['Example',role]);assert.ok(!value.includes('Example'));assert.deepEqual(decodeCursor(key,bind,value),['Example',role]);
  assert.throws(()=>decodeCursor(key,cursorBinding(key,{...actor,policyVersion:'2'},'users',{search:'Example',limit:25}),value));
  assert.throws(()=>decodeCursor(key,bind,value.slice(0,-4)+'AAAA'));
});
test('logical payload digest binds action and target and rejects change',()=>{
  const d=payloadDigest(key,A.userEdit,uuid,{name:'Example'});
  assertSamePayload(d,payloadDigest(key,A.userEdit,uuid,{name:'Example'}));assert.throws(()=>assertSamePayload(d,payloadDigest(key,A.userEdit,uuid,{name:'Changed'})));assert.throws(()=>assertSamePayload(d,payloadDigest(key,A.userEdit,role,{name:'Example'})));
});
test('ordinary actor cannot grant beyond ceiling or sensitive access management',()=>{
  const actor={actions:[A.userView,A.userAssign],role:{protected:false}};
  assertCeiling(actor,[A.userView]);assert.throws(()=>assertCeiling(actor,[A.userEdit]));assert.throws(()=>assertCeiling(actor,[A.userAssign],[A.userAssign]));assertCeiling({actions:[],role:{protected:true}},[A.userAssign],[A.userAssign]);
  assert.equal(maskMobile('+919876543210'),'+91 ••••••3210');
});

test('detail scope predicate reuses visible role grants without bypassing protected account or ceiling checks',async()=>{
 const {assertVisibleScopeTarget}=await import('../src/modules/identity/identity-admin-common.ts');
 const actor={user:{id:'actor'},role:{protected:false},actions:[A.userView,'locations.assign_scope',A.roleView]},target={id:'target',active:true},role={id:'role',protected:false,active:true};
 const noQuery=()=>{throw new Error('Unexpected duplicate role grant query');};
 await assertVisibleScopeTarget(noQuery,actor,target,role,[{action_key:A.roleView,sensitive:false}]);
 await assert.rejects(assertVisibleScopeTarget(noQuery,actor,target,role,[{action_key:A.roleView,sensitive:true}]),e=>e.status===403);
 await assert.rejects(assertVisibleScopeTarget(noQuery,actor,target,role,[{action_key:A.roleEdit,sensitive:false}]),e=>e.status===403);
 const root={...actor,role:{protected:true}};
 await assertVisibleScopeTarget(noQuery,root,target,role);
 await assert.rejects(assertVisibleScopeTarget(noQuery,root,{...target,id:'actor'},role),e=>e.status===403);
 await assert.rejects(assertVisibleScopeTarget(noQuery,root,target,{...role,protected:true}),e=>e.status===403);
 await assert.rejects(assertVisibleScopeTarget(noQuery,root,{...target,active:false},role),e=>e.status===409);
 await assert.rejects(assertVisibleScopeTarget(noQuery,root,target,{...role,active:false}),e=>e.status===409);
 await assert.rejects(assertVisibleScopeTarget(noQuery,{...root,actions:[A.userView]},target,role),e=>e.status===403);
 let reads=0;const tx=()=>{reads++;const q={join:()=>q,where:()=>q,select:()=>q,orderBy:async()=>[{action_key:A.roleView,sensitive:false}]};return q;};
 await assertVisibleScopeTarget(tx,actor,target,role);assert.equal(reads,1);
});
