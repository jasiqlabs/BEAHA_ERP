import test from 'node:test';
import assert from 'node:assert/strict';
import {stageMissingImages} from '../src/modules/products/stage-missing-images.ts';
test('two concurrent stages, original selection order, progress and no extra calls',async()=>{
 const slots=[],progress=[],calls=[];let active=0,peak=0;
 const stage=async file=>{calls.push(file);active++;peak=Math.max(peak,active);await new Promise(r=>setTimeout(r,file===0?15:1));active--;return 'stage-'+file;};
 const out=await stageMissingImages([0,1,2,3,4],slots,stage,()=>true,n=>progress.push(n));
 assert.equal(peak,2);assert.deepEqual(calls,[0,1,2,3,4]);assert.deepEqual(out,['stage-0','stage-1','stage-2','stage-3','stage-4']);assert.deepEqual(progress,[2,4,5]);
});
test('failed batch preserves confirmed slots and retry stages only missing selections',async()=>{
 const slots=[],calls=[];
 await assert.rejects(stageMissingImages([0,1,2],slots,async file=>{calls.push(file);if(file===0)throw Error('upload failed');return 'stage-'+file;},()=>true,()=>{}),/upload failed/);
 assert.deepEqual(calls,[0,1]);assert.equal(slots[1],'stage-1');
 const retry=[];const out=await stageMissingImages([0,1,2],slots,async file=>{retry.push(file);return 'stage-'+file;},()=>true,()=>{});
 assert.deepEqual(retry,[0,2]);assert.deepEqual(out,['stage-0','stage-1','stage-2']);
});
test('unmounted operation does not start later batches or report completion',async()=>{
 const slots=[],calls=[];let current=true;
 const out=await stageMissingImages([0,1,2],slots,async file=>{calls.push(file);current=false;return 'stage-'+file;},()=>current,()=>assert.fail('unexpected progress'));
 assert.equal(out,null);assert.deepEqual(calls,[0,1]);assert.deepEqual(slots,[]);
});
test('existing slots are not re-uploaded and empty work performs no write',async()=>{
 const slots=['a','b'];
 assert.deepEqual(await stageMissingImages([0,1],slots,async()=>assert.fail('unexpected upload'),()=>true,()=>assert.fail('unexpected progress')),['a','b']);
 assert.deepEqual(await stageMissingImages([],[],async()=>assert.fail('unexpected upload'),()=>true,()=>{}),[]);
});
