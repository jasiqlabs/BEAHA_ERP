import test from 'node:test';
import assert from 'node:assert/strict';
import {requestJson,RequestFault,FormInputFault,formInputMessage} from '../src/shared/api.ts';
import {uncertainOtpRequest} from '../src/modules/identity/form-review.ts';
test('malformed successful write response is unknown, not a confirmed failure',async()=>{
 const original=globalThis.fetch;
 try{for(const status of [200,201,202]){globalThis.fetch=async()=>new Response('not json',{status});await assert.rejects(requestJson('/identity/users',{method:'POST',body:'{}'}),e=>e instanceof RequestFault&&e.status===0&&e.details.code==='INVALID_RESPONSE'&&uncertainOtpRequest(e.status));}}
 finally{globalThis.fetch=original;}
});
test('genuine no-content response and known validation rejection remain distinct',async()=>{
 const original=globalThis.fetch;
 try{globalThis.fetch=async()=>new Response(null,{status:204});assert.equal(await requestJson('/auth/logout',{method:'POST',body:'{}'}),undefined);globalThis.fetch=async()=>new Response(JSON.stringify({error:{code:'VALIDATION',message:'Check details.'}}),{status:422});await assert.rejects(requestJson('/identity/users',{method:'POST',body:'{}'}),e=>e.status===422&&e.details.code==='VALIDATION');}
 finally{globalThis.fetch=original;}
});

test('unsafe path traversal and external paths remain rejected before transport',async()=>{
 const original=globalThis.fetch;let calls=0;globalThis.fetch=async()=>{calls++;return Response.json({});};
 try{for(const path of ['/customers/../identity/users','//example.test/users','https://example.test/users','/customers/%2e%2e/users'])await assert.rejects(requestJson(path),e=>e.status===0&&e.details.code==='INVALID_ROUTE');assert.equal(calls,0);}
 finally{globalThis.fetch=original;}
});

test('browser displays only approved guidance and validated support references',async()=>{
 const original=globalThis.fetch;
 try{
  const reply=(message,field,supportRef)=>new Response(JSON.stringify({error:{code:'VALIDATION',message,field,supportRef}}),{status:422});
  globalThis.fetch=async()=>reply('Select a product from the list.','skuId','ABCDEF012345');
  await assert.rejects(requestJson('/products'),e=>e instanceof RequestFault&&e.message==='Select a product from the list.'&&e.details.field==='skuId'&&e.details.supportRef==='ABCDEF012345');
  for(const value of ['TypeError: Cannot read properties of undefined','SQLSTATE 23505: duplicate key value','SELECT * FROM users','record 10000000-0000-4000-8000-000000000001','postgresql://user:secret@db.example/test','line one\nline two']){
   globalThis.fetch=async()=>reply(value,'10000000-0000-4000-8000-000000000001','secret');
   await assert.rejects(requestJson('/products'),e=>e instanceof RequestFault&&e.message==='The request could not be confirmed. Please try again later.'&&e.details.field===undefined&&e.details.supportRef===undefined);
  }
  assert.equal(formInputMessage(new FormInputFault('Enter a positive amount.'),'Review details.'),'Enter a positive amount.');
  assert.equal(formInputMessage(new TypeError('Cannot read properties of undefined'),'Review details.'),'Review details.');
 }finally{globalThis.fetch=original;}
});

import {policyMutationHint,validWorkspaceHint} from '../src/shared/workspace-invalidation.ts';
test('workspace hints contain only a finite non-sensitive category',()=>{
 for(const action of ['identity.roles.edit','identity.users.change_status','locations.assign_scope','employees.edit'])assert.equal(policyMutationHint(action),'policy');
 for(const action of ['sales.pos.complete','wallet.credit','purchases.complete','journals.post',''])assert.equal(policyMutationHint(action),'read');
 assert.equal(validWorkspaceHint('policy'),true);assert.equal(validWorkspaceHint('read'),true);for(const v of [{branchId:'private'},'sales.pos.complete','anything',null])assert.equal(validWorkspaceHint(v),false);
});

import {LogicalAttemptLock} from '../src/shared/logical-attempt-lock.ts';
import {unresolvedFilterSelection} from '../src/modules/identity/form-review.ts';
test('an original logical payload cannot be sent or checked concurrently across remounts',()=>{const lock=new LogicalAttemptLock(),original={requestKey:'opaque'},other={requestKey:'different'};assert.equal(lock.acquire(original),true);assert.equal(lock.acquire(original),false);assert.equal(lock.acquire(other),true);lock.release(original);assert.equal(lock.acquire(original),true);lock.release(original);lock.release(other);});
test('filter option disappearance must not silently broaden the selected scope',()=>{assert.equal(unresolvedFilterSelection('',[]),false);assert.equal(unresolvedFilterSelection('branch-a',[{id:'branch-a'}]),false);assert.equal(unresolvedFilterSelection('branch-a',[{id:'branch-b'}]),true);assert.equal(unresolvedFilterSelection('employee-a',[]),true);});

import {createRecoveryWarning} from '../src/modules/identity/recovery-warning.ts';
test('reload marker is a non-sensitive boolean, not a stored transaction',()=>{
 const values=new Map(),storage={getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)};
 const original=createRecoveryWarning(storage);original.setPending(true);assert.deepEqual([...values],[['beaha-change-unconfirmed','1']]);
 const afterReload=createRecoveryWarning(storage);assert.equal(afterReload.hasInterrupted(),true);afterReload.setPending(false);assert.equal(values.size,1);
 assert.equal(afterReload.canStartNew(),false);assert.equal(afterReload.acknowledge(false),false);assert.equal(afterReload.canStartNew(),false);afterReload.acknowledge(true);assert.equal(afterReload.canStartNew(),true);assert.equal(values.size,0);original.setPending(true);original.preserve();original.setPending(false);assert.equal(original.hasInterrupted(),true);assert.equal(original.canStartNew(),false);original.acknowledge(true);assert.equal(values.size,0);
});

test('passive reads cannot manufacture interactive session activity',async()=>{
 const original=globalThis.fetch,calls=[];globalThis.fetch=async(url,init)=>{calls.push([url,new Headers(init.headers).get('X-BEAHA-Activity')]);return Response.json({});};
 try{await requestJson('/catalog');await requestJson('/wallet/customers/opaque/balance');await requestJson('/auth/me');await requestJson('/auth/me',{headers:{'X-BEAHA-Activity':'interactive'}});await requestJson('/sales',{headers:{'X-BEAHA-Activity':'interactive'}});await requestJson('/pos/complete',{method:'POST',body:'{}'});assert.deepEqual(calls.map(x=>x[1]),['passive','passive','passive','interactive','passive',null]);}finally{globalThis.fetch=original;}
});

test('unbounded JSON reads have a default deadline, explicit caller signal is retained, writes unchanged',async()=>{const original=globalThis.fetch,calls=[];globalThis.fetch=async(_url,init)=>{calls.push(init.signal);return Response.json({});};try{await requestJson('/catalog');const signal=new AbortController().signal;await requestJson('/reports',{signal});await requestJson('/pos/complete',{method:'POST',body:'{}'});assert.ok(calls[0] instanceof AbortSignal);assert.equal(calls[1],signal);assert.equal(calls[2],undefined);}finally{globalThis.fetch=original;}});

test('local refresh hints do not accept arbitrary payloads',()=>{for(const v of ['ready','recheck',{actor:'private'},42])assert.equal(validWorkspaceHint(v),false);});

test('interrupted outcome denies new logical submissions until explicit reconciliation acknowledgment',()=>{const values=new Map(),storage={getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)};const current=createRecoveryWarning(storage);let changes=0;const stop=current.subscribe(()=>changes++);current.setPending(true);current.preserve();current.setPending(false);assert.equal(current.canStartNew(),false);assert.equal(createRecoveryWarning(storage).canStartNew(),false);assert.equal(current.acknowledge(false),false);assert.equal(current.canStartNew(),false);assert.equal(current.acknowledge(true),true);assert.equal(current.canStartNew(),true);assert.equal(changes,4);stop();});
