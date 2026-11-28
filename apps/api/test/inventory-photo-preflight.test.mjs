import test from 'node:test';
import assert from 'node:assert/strict';
import {usableInventoryStage,verifyInventoryStageBytes} from '../src/modules/inventory/inventory-photo-preflight.ts';
const now=new Date('2026-11-28T00:00:00Z');
const stage={id:'stage',actor_id:'operator',location_id:'warehouse',unit_id:null,stored_at:now,bound_at:null,expires_at:new Date(+now+1800000),delete_claimed_at:null,deleted_at:null,storage_ref:'opaque',byte_size:4,sha256:Buffer.alloc(32)};
test('QA11: only current same-actor, same-location, stored unbound stages qualify',()=>{
 assert.equal(usableInventoryStage(stage,'operator','warehouse',now),true);
 for(const patch of [{actor_id:'other'},{location_id:'other'},{unit_id:'bound'},{stored_at:null},{bound_at:now},{expires_at:now},{delete_claimed_at:now},{deleted_at:now}]){
  assert.equal(usableInventoryStage({...stage,...patch},'operator','warehouse',now),false);
 }
});
test('QA11: empty stage list needs no storage, but selected stages fail closed',async()=>{
 assert.equal(await verifyInventoryStageBytes([],undefined),true);
 assert.equal(await verifyInventoryStageBytes([stage],undefined),false);
 assert.equal(await verifyInventoryStageBytes([stage],{async read(){throw Error('missing or corrupt file');}}),false);
});
test('QA11: check stored metadata and verify all selected files sequentially',async()=>{
 const refs=[];
 const reader={async read(ref,size,hash){refs.push(ref);assert.equal(size,4);assert.deepEqual(hash,stage.sha256);return Buffer.alloc(4);}};
 for(const patch of [{byte_size:0},{byte_size:5242881},{sha256:Buffer.alloc(31)}]){
  assert.equal(await verifyInventoryStageBytes([{...stage,...patch}],reader),false);
 }
 assert.deepEqual(refs,[]);
 assert.equal(await verifyInventoryStageBytes([stage,{...stage,storage_ref:'second'}],reader),true);
 assert.deepEqual(refs,['opaque','second']);
});
