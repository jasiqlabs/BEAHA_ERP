import test from 'node:test';
import assert from 'node:assert/strict';
import {applyAggregateTransferLeg,retainedUnavailableQuantity} from '../src/modules/inventory/inventory-aggregate-transition.ts';
const ref=n=>'10000000-0000-4000-8000-'+String(n).padStart(12,'0');
const a={user:{id:ref(1)}},sku=ref(2),family=ref(3),src=ref(4),dst=ref(5),unit=ref(6),key=Buffer.alloc(32,7);
const dispatch={sourceRef:ref(7),lineRef:ref(8),skuId:sku,skuVersion:'1',sourceLocationId:src,destinationLocationId:dst,baseQty:'5',reason:'Dispatch',leg:'STN_DISPATCH'};
function fixture(){
 const movements=[],balances=new Map([[src,{available_qty:'5',version:'1'}]]),queries=[];
 function tx(table){
  let where={},insert;
  const q={where(v){Object.assign(where,v);queries.push([table,'where',v]);return q;},whereIn(){return q;},whereNull(k){queries.push([table,'whereNull',k]);return q;},select(){return q;},forShare(){return q;},forUpdate(){return q;},count(){return q;},sum(){return q;},onConflict(){return q;},
   async first(){if(table==='products_sku')return {id:sku,family_id:family,active:true,version:'1'};if(table==='products_family')return {id:family,kind:'GOODS',serialized:false,base_unit_id:unit,active:true,version:'1'};if(table==='inventory_balance')return balances.get(where.location_id);if(table==='inventory_unit')return {qty:where.unavailable_reason==='DAMAGED_RETURN'&&where.state==='UNAVAILABLE'?'1':'3'};if(table==='inventory_movement')return {qty:where.source_kind==='SALES_RETURN'&&where.available_delta==='0'?'2.500000':'20'};throw Error(table);},
   insert(v){insert=v;return q;},async ignore(){if(!balances.has(insert.location_id))balances.set(insert.location_id,{available_qty:'0',version:'1'});},
   async update(v){const current=balances.get(where.location_id);if(!current||current.version!==where.version)return 0;balances.set(where.location_id,{...current,...v});return 1;},
   then(resolve,reject){return Promise.resolve().then(()=>{if(table==='inventory_movement'){if(insert){movements.push(insert);return [];}return movements.filter(m=>m.source_ref===where.source_ref&&m.line_ref===where.line_ref);}throw Error(table);}).then(resolve,reject);}};
  return q;
 }
 tx.raw=async(sql,args)=>{queries.push(['raw',sql,args]);return {};};
 return {tx,movements,balances,queries};
}
test('QA08 exact aggregate transfer: dispatch, full receive, replay and no duplicate destination credit',async()=>{
 const f=fixture(),d=await applyAggregateTransferLeg(f.tx,a,dispatch,key);assert.equal(f.balances.get(src).available_qty,'0');assert.equal(f.movements[0].available_delta,'-5');assert.equal(f.movements.filter(m=>m.source_kind==='STN_DISPATCH').length,1);
 const receive={...dispatch,leg:'STN_RECEIPT',reason:'Receive'};
 const r=await applyAggregateTransferLeg(f.tx,a,receive,key);assert.equal(f.balances.get(dst).available_qty,'5');assert.equal(f.movements[1].available_delta,'5');assert.equal((await applyAggregateTransferLeg(f.tx,a,receive,key)).movementRef,r.movementRef);assert.equal((await applyAggregateTransferLeg(f.tx,a,dispatch,key)).movementRef,d.movementRef);
 assert.equal(f.movements.length,2);assert.equal(f.balances.get(dst).available_qty,'5');assert.equal(f.movements.reduce((n,m)=>n+Number(m.available_delta),0),0);
 await assert.rejects(applyAggregateTransferLeg(f.tx,a,{...receive,baseQty:'4'},key),/matching stock transfer/);
});
test('QA08 reject unmatched receipt, insufficient dispatch and mismatched destination',async()=>{
 const f=fixture();await assert.rejects(applyAggregateTransferLeg(f.tx,a,{...dispatch,leg:'STN_RECEIPT'},key),/matching stock transfer/);
 await assert.rejects(applyAggregateTransferLeg(f.tx,a,{...dispatch,baseQty:'6'},key),/Not enough available/);
 await applyAggregateTransferLeg(f.tx,a,dispatch,key);
 await assert.rejects(applyAggregateTransferLeg(f.tx,a,{...dispatch,leg:'STN_RECEIPT',destinationLocationId:ref(10)},key),/request was already used/);
 assert.equal(f.movements.length,1);assert.equal(f.balances.has(dst),false);
});
test('QA09 retained unavailable counts only damaged returns and excludes manually removed/supplier-returned quantities',async()=>{
 const f=fixture();assert.equal(await retainedUnavailableQuantity(f.tx,sku,src,true),'1');assert.equal(await retainedUnavailableQuantity(f.tx,sku,src,false),'2.5');
 assert.ok(f.queries.some(q=>q[0]==='inventory_unit'&&q[2]?.unavailable_reason==='DAMAGED_RETURN'));
 assert.ok(f.queries.some(q=>q[0]==='inventory_movement'&&q[2]?.source_kind==='SALES_RETURN'&&q[2]?.available_delta==='0'));
});
