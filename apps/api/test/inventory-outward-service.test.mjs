import test from 'node:test';
import assert from 'node:assert/strict';
import {InventoryOutwardService,OUTWARD} from '../src/modules/inventory/inventory-outward-service.ts';
import {parseOutwardEntry,validateOutwardLine} from '../src/modules/inventory/inventory-input.ts';
import {changeDigest} from '../src/modules/identity/public.ts';
import {ApiFault} from '../src/platform/http-fault.ts';
// Actual outward service with deterministic scripted DB/auth boundaries. Not a real transaction or concurrency test.
const ref=n=>'10000000-0000-4000-8000-'+String(n).padStart(12,'0');
const a=ref(1),b=ref(2),uid=ref(3),sku=ref(4),physical=ref(5),family=ref(6),phoneFamily=ref(7),piece=ref(8),carton=ref(9),key=ref(10),entry=ref(11);
const req={token:'synthetic-session',csrf:'synthetic-csrf'};
const env={IDENTITY_CURSOR_HMAC_KEY:'a'.repeat(64),IDENTITY_OPERATION_HMAC_KEY:'b'.repeat(64)};
const actor={user:{id:uid},role:{protected:false},actions:[OUTWARD],policyVersion:'1'};
const location={id:a,name:'Synthetic warehouse',type:'WAREHOUSE',active:true,registration_id:null};
const unit=ref(12);
const body={locationId:a,requestKey:key,reason:'Remove stock',lines:[{skuId:sku,unitId:piece,qty:'2'},{skuId:physical,unitId:piece,qty:'1',selectedUnitIds:[unit]}]};
const fail=(status,code)=>e=>e instanceof ApiFault&&e.status===status&&e.safe.code===code;
const scope=['locations_location as l','first',location];
const productScript=[
 ['products_sku','rows',[{id:sku,family_id:family},{id:physical,family_id:phoneFamily}]],
 ['products_family','rows',[{id:family,name:'Aggregate',kind:'GOODS',serialized:false,base_unit_id:piece,active:true,version:'1'},{id:phoneFamily,name:'Physical',kind:'GOODS',serialized:true,base_unit_id:piece,active:true,version:'1'}]],
 ['products_sku','rows',[{id:sku,family_id:family,item_code:'SYN-A',active:true,version:'1'},{id:physical,family_id:phoneFamily,item_code:'SYN-B',active:true,version:'1'}]],
 ['products_unit','rows',[{id:piece,name:'Piece',active:true},{id:carton,name:'Carton',active:true}]],
 ['products_family_unit as m','rows',[{family_id:family,unit_id:piece,numerator:'1',denominator:'1'},{family_id:phoneFamily,unit_id:piece,numerator:'1',denominator:'1'}]],
];
function fixture(script,current=actor,photoReader){
 const pending=[...script],calls=[],authCalls=[];
 function terminal(table,method,args=[]){calls.push({table,method,args});const next=pending.shift();assert.ok(next,'Unexpected '+table+' '+method);assert.equal(table,next[0]);assert.equal(method,next[1]);if(next[2] instanceof Error)throw next[2];return typeof next[2]==='function'?next[2](calls,args):next[2];}
 function tx(table){const q={};
  for(const method of ['where','whereIn','select','orderBy','forShare','forUpdate','onConflict'])q[method]=(...args)=>{calls.push({table,method,args});return q;};
  q.first=async(...args)=>terminal(table,'first',args);
  q.insert=(...args)=>{calls.push({table,method:'insert',args});q.then=(resolve,reject)=>Promise.resolve().then(()=>terminal(table,'inserted')).then(resolve,reject);return q;};
  q.ignore=async()=>terminal(table,'ignored');
  q.then=(resolve,reject)=>Promise.resolve().then(()=>terminal(table,'rows')).then(resolve,reject);return q;
 }
 tx.raw=async(sql,args=[])=>terminal(sql.startsWith('SELECT pg_advisory')?'advisory':sql.startsWith('UPDATE inventory_balance')?'balance-update':sql.startsWith('UPDATE inventory_unit')?'unit-update':'clock','raw',[sql,args]);
 const auth={async authorize(token,options,work){assert.equal(token,req.token);authCalls.push(options);if(options.actions?.some(action=>!current.actions.includes(action)))throw new ApiFault(403,{code:'ACCESS_DENIED',message:'Access denied.'});if(options.mutation)assert.equal(options.csrf,req.csrf);return work(tx,current);}};
 return {svc:new InventoryOutwardService(auth,env),tx,calls,authCalls,done(){assert.deepEqual(pending,[]);},noWrites(){assert.ok(!calls.some(c=>c.method==='insert'||c.table==='balance-update'||c.table==='unit-update'));}};
}
const lock=['advisory','raw',{}],noReceipt=['inventory_operation','first',undefined];
const preparedPrefix=[scope,lock,noReceipt,...productScript];
const balances=['inventory_balance','rows',[{location_id:a,sku_id:sku,available_qty:'5.000000',version:'1'},{location_id:a,sku_id:physical,available_qty:'1.000000',version:'1'}]];
const inserts=table=>[table,'inserted',[]];

const units=['inventory_unit','rows',[{id:unit,sku_id:physical,state:'AVAILABLE',location_id:a,version:'1'}]];
const success=[...preparedPrefix,balances,units,['unit-update','raw',{rowCount:1}],['balance-update','raw',{rowCount:2}],inserts('inventory_entry'),inserts('inventory_entry_line'),inserts('inventory_movement'),inserts('inventory_audit'),inserts('inventory_operation'),['inventory_entry','first',calls=>({id:calls.find(c=>c.table==='inventory_entry'&&c.method==='insert').args[0].id,number:'18',location_id:a,kind:'OUTWARD',occurred_at:new Date('2026-11-28T00:00:00Z')})],['inventory_entry_line','rows',[{sku_name:'Aggregate · SYN-A',base_qty:'2'},{sku_name:'Physical · SYN-B',base_qty:'1'}]]];
test('QA01: mixed quantity and physical removal produces negative immutable journal and exact new balances',async()=>{
 const f=fixture(success);const result=await f.svc.outward(req,body);
 assert.equal(result.numberDisplay,'SO-18');assert.equal(result.confirmed,true);
 const get=(table,method)=>f.calls.find(c=>c.table===table&&c.method===method).args;
 assert.deepEqual(get('balance-update','raw')[1], [sku,'3','2','1','2',physical,'0','1','1','2',a]);
 assert.match(get('unit-update','raw')[0],/MANUAL_REMOVAL/);assert.deepEqual(get('unit-update','raw')[1],[unit,physical,'1','2',a]);
 const movements=get('inventory_movement','insert')[0];assert.deepEqual(movements.map(m=>[m.available_delta,m.unit_id,m.to_state]),[['-2',null,null],['-1',unit,'UNAVAILABLE']]);
 assert.ok(f.calls.findIndex(c=>c.table==='inventory_balance'&&c.method==='forUpdate')<f.calls.findIndex(c=>c.table==='inventory_unit'&&c.method==='forUpdate'));f.done();
});
test('QA02/05/06: insufficient, absent or ineligible physical units reject before updates',async()=>{
 for(const bad of [[],[{id:unit,sku_id:physical,state:'IN_TRANSIT',location_id:null,version:'1'}],[{id:unit,sku_id:sku,state:'AVAILABLE',location_id:a,version:'1'}]]){
  const f=fixture([...preparedPrefix,balances,['inventory_unit','rows',bad]]);await assert.rejects(f.svc.outward(req,body),fail(409,'STOCK_UNIT_UNAVAILABLE'));f.noWrites();f.done();
 }
 const f=fixture([...preparedPrefix,['inventory_balance','rows',[{location_id:a,sku_id:sku,available_qty:'1',version:'1'},{location_id:a,sku_id:physical,available_qty:'1',version:'1'}]]]);await assert.rejects(f.svc.outward(req,body),fail(409,'INSUFFICIENT_STOCK'));f.noWrites();f.done();
});
test('QA03: view-only and unassigned scope reject before stock query',async()=>{
 const f=fixture([], {...actor,actions:['inventory.stock.view']});await assert.rejects(f.svc.outward(req,body),fail(403,'ACCESS_DENIED'));f.noWrites();f.done();
 const g=fixture([['locations_location as l','first',undefined]]);await assert.rejects(g.svc.outward(req,body),fail(403,'ACCESS_DENIED'));g.noWrites();g.done();
});
test('QA04/10: same key replay and changed payload conflict with current location checked',async()=>{
 const previous={actor_id:uid,action_key:OUTWARD,request_key:key,location_id:a,payload_digest:changeDigest(Buffer.from(env.IDENTITY_OPERATION_HMAC_KEY,'hex'),OUTWARD,null,parseOutwardEntry(body)),result_ref:entry,result_version:'1'};
 const f=fixture([scope,lock,['inventory_operation','first',previous],scope,['inventory_entry','first',{id:entry,number:'18',location_id:a,kind:'OUTWARD',occurred_at:new Date('2026-11-28T00:00:00Z')}],['inventory_entry_line','rows',[{sku_name:'Synthetic',base_qty:'2'}]]]);assert.equal((await f.svc.outward(req,body)).entryRef,entry);f.noWrites();f.done();
 const g=fixture([scope,lock,['inventory_operation','first',previous],scope]);await assert.rejects(g.svc.outward(req,{...body,reason:'Changed'}),fail(409,'OPERATION_CONFLICT'));g.noWrites();g.done();
 const h=fixture([['inventory_operation','first',previous],scope]);assert.equal((await h.svc.operationStatus(req,key)).resultRef,entry);h.noWrites();h.done();
});
test('QA07: audit failure propagates without receipt or confirmation; actual rollback belongs to database transaction',async()=>{
 const i=success.findIndex(r=>r[0]==='inventory_audit'),failure=new Error('Synthetic audit insertion failure');
 const f=fixture([...success.slice(0,i),['inventory_audit','inserted',failure]]);await assert.rejects(f.svc.outward(req,body),e=>e===failure);assert.ok(!f.calls.some(c=>c.table==='inventory_operation'&&c.method==='insert'));f.done();
});
test('QA02/06: checked update conflict produces no success receipt',async()=>{
 const f=fixture([...preparedPrefix,balances,units,['unit-update','raw',{rowCount:0}]]);await assert.rejects(f.svc.outward(req,body),fail(409,'STOCK_UNIT_UNAVAILABLE'));assert.ok(!f.calls.some(c=>c.table==='inventory_entry'));f.done();
});
test('outward input rejects duplicate physical units, inward-only payload and quantity/count mismatch',()=>{
 assert.equal(parseOutwardEntry(body).lines[1].selectedUnitIds.length,1);
 assert.throws(()=>parseOutwardEntry({...body,lines:[body.lines[1],body.lines[1]]}),/only once/);
 assert.throws(()=>parseOutwardEntry({...body,lines:[{...body.lines[0],newUnits:[]}]}),/Review/);
 assert.throws(()=>validateOutwardLine(parseOutwardEntry(body).lines[1],{active:true,kind:'GOODS',serialized:true},'2'),/exactly one/);
 assert.throws(()=>validateOutwardLine(parseOutwardEntry(body).lines[1],{active:true,kind:'GOODS',serialized:false},'1'),/quantity tracking/);
});
