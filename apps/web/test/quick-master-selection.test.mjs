import test from 'node:test';
import assert from 'node:assert/strict';
import {confirmedMasterChoice} from '../src/modules/products/quick-master-selection.ts';
const id='11111111-1111-4111-8111-111111111111';
const other='22222222-2222-4222-8222-222222222222';
const row=(id,name,active=true)=>({id,name,active,version:'1',allowedActions:[]});
for(const kind of ['brand','category','group','tag','unit']){
 test('confirmed '+kind+' resolves the exact active receipt identity',async()=>{
  const expected={...row(id,'Synthetic value'),...(kind==='unit'?{abbreviation:'SV'}:{})};
  let calls=0;
  const result=await confirmedMasterChoice(async(k,q)=>{
   calls++;assert.equal(k,kind);assert.deepEqual(q,{search:'Synthetic value',active:true,limit:25});
   return {items:[row(other,'Synthetic value'),expected],nextCursor:null};
  },kind,id,' Synthetic value ');
  assert.equal(result,expected);assert.equal(calls,1);
 });
}
test('matching name alone never selects another master',async()=>{
 assert.equal(await confirmedMasterChoice(async()=>({items:[row(other,'Same')],nextCursor:null}),'brand',id,'Same'),null);
});
test('retired confirmed master is not selected',async()=>{
 assert.equal(await confirmedMasterChoice(async()=>({items:[row(id,'Same',false)],nextCursor:null}),'brand',id,'Same'),null);
});
test('missing receipt or search cannot trigger an unbounded lookup',async()=>{
 const read=async()=>{throw Error('unexpected read');};
 assert.equal(await confirmedMasterChoice(read,'brand',id,' '),null);
 assert.equal(await confirmedMasterChoice(read,'brand','','Same'),null);
});
test('refresh errors remain errors rather than false success or empty data',async()=>{
 const error=new Error('network');
 await assert.rejects(confirmedMasterChoice(async()=>{throw error;},'brand',id,'Same'),e=>e===error);
});
