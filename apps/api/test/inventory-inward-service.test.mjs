import test from 'node:test';
import assert from 'node:assert/strict';
import {InventoryInwardService,INWARD,inventoryIdentityChangeChecker} from '../src/modules/inventory/inventory-inward-service.ts';
import {prepareInventoryInward} from '../src/modules/products/public.ts';
import {parseInwardEntry} from '../src/modules/inventory/inventory-input.ts';
import {changeDigest} from '../src/modules/identity/public.ts';
import {ApiFault} from '../src/platform/http-fault.ts';

// Actual owner methods with scripted query/authorization adapters, not real HTTP,
// session authentication, database isolation, locks or rollback execution.
const ref=n=>'10000000-0000-4000-8000-'+String(n).padStart(12,'0');
const a=ref(1),b=ref(2),uid=ref(3),sku=ref(4),physical=ref(5),family=ref(6),phoneFamily=ref(7),piece=ref(8),carton=ref(9),key=ref(10),entry=ref(11);
const req={token:'synthetic-session',csrf:'synthetic-csrf'};
const env={IDENTITY_CURSOR_HMAC_KEY:'a'.repeat(64),IDENTITY_OPERATION_HMAC_KEY:'b'.repeat(64)};
const actor={user:{id:uid},role:{protected:false},actions:[INWARD,'inventory.serial.photo_upload'],policyVersion:'1'};
const location={id:a,name:'Synthetic warehouse',type:'WAREHOUSE',active:true,registration_id:null};
const body={locationId:a,requestKey:key,reason:'Opening stock',lines:[{skuId:sku,unitId:carton,qty:'2'},{skuId:physical,unitId:piece,qty:'1',newUnits:[{serial:'Synthetic serial',imeis:['000000000000001','000000000000002']}]}]};
const fail=(status,code)=>e=>e instanceof ApiFault&&e.status===status&&e.safe.code===code;
const scope=['locations_location as l','first',location];
const productScript=[
 ['products_sku','rows',[{id:sku,family_id:family},{id:physical,family_id:phoneFamily}]],
 ['products_family','rows',[{id:family,name:'Aggregate',kind:'GOODS',serialized:false,base_unit_id:piece,active:true,version:'1'},{id:phoneFamily,name:'Physical',kind:'GOODS',serialized:true,base_unit_id:piece,active:true,version:'1'}]],
 ['products_sku','rows',[{id:sku,family_id:family,item_code:'SYN-A',active:true,version:'1'},{id:physical,family_id:phoneFamily,item_code:'SYN-B',active:true,version:'1'}]],
 ['products_unit','rows',[{id:piece,name:'Piece',active:true},{id:carton,name:'Carton',active:true}]],
 ['products_family_unit as m','rows',[{family_id:family,unit_id:carton,numerator:'12',denominator:'1'},{family_id:phoneFamily,unit_id:piece,numerator:'1',denominator:'1'}]],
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
 tx.raw=async(sql,args=[])=>terminal(sql.startsWith('SELECT pg_advisory')?'advisory':sql.startsWith('UPDATE inventory_balance')?'balance-update':sql.startsWith('UPDATE inventory_photo')?'photo-update':'clock','raw',[sql,args]);
 const auth={async authorize(token,options,work){assert.equal(token,req.token);authCalls.push(options);if(options.actions?.some(action=>!current.actions.includes(action)))throw new ApiFault(403,{code:'ACCESS_DENIED',message:'Access denied.'});if(options.mutation)assert.equal(options.csrf,req.csrf);return work(tx,current);}};
 return {svc:new InventoryInwardService(auth,env,photoReader),tx,calls,authCalls,done(){assert.deepEqual(pending,[]);},noWrites(){assert.ok(!calls.some(c=>c.method==='insert'||c.table==='balance-update'||c.table==='photo-update'));}};
}
const lock=['advisory','raw',{}],noReceipt=['inventory_operation','first',undefined];
const preparedPrefix=[scope,lock,noReceipt,...productScript];
const balances=['inventory_balance','rows',[{location_id:a,sku_id:sku,available_qty:'0.000000',version:'1'},{location_id:a,sku_id:physical,available_qty:'0.000000',version:'1'}]];
const inserts=table=>[table,'inserted',[]];
test('QA01/06/10: actual owner transaction plans exact two lines, 24+1 units, two IMEIs and two movements',async()=>{
 const f=fixture([...preparedPrefix,['inventory_balance','ignored',[]],balances,inserts('inventory_unit'),inserts('inventory_imei'),['balance-update','raw',{rowCount:2}],inserts('inventory_entry'),inserts('inventory_entry_line'),inserts('inventory_movement'),inserts('inventory_audit'),inserts('inventory_operation'),['inventory_entry','first',calls=>({id:calls.find(c=>c.table==='inventory_entry'&&c.method==='insert').args[0].id,number:'17',location_id:a,kind:'INWARD',occurred_at:new Date('2026-11-28T00:00:00Z')})],['inventory_entry_line','rows',[{sku_name:'Aggregate · SYN-A',base_qty:'24.000000'},{sku_name:'Physical · SYN-B',base_qty:'1.000000'}]]]);
 const result=await f.svc.inward(req,body);assert.equal(result.numberDisplay,'SI-17');assert.equal(result.confirmed,true);assert.deepEqual(result.lines.map(l=>l.baseQty),['24','1']);
 const inserted=table=>f.calls.find(c=>c.table===table&&c.method==='insert').args[0];
 assert.equal(inserted('inventory_unit').length,1);assert.equal(inserted('inventory_imei').length,2);assert.ok(inserted('inventory_imei').every(i=>i.unit_id===inserted('inventory_unit')[0].id));
 assert.equal(inserted('inventory_entry_line').length,2);assert.equal(inserted('inventory_movement').length,2);assert.equal(inserted('inventory_movement')[0].available_delta,'24');assert.equal(inserted('inventory_movement')[1].available_delta,'1');assert.equal(inserted('inventory_operation').location_id,a);
 assert.ok(f.calls.findIndex(c=>c.table==='products_family'&&c.method==='forShare')<f.calls.findIndex(c=>c.table==='inventory_balance'&&c.method==='forUpdate'));
 assert.equal(f.authCalls[0].mutation,true);f.done();
});
test('QA02/03/08: wrong scope, view only, service or inactive unit rejects before stock persistence',async()=>{
 const denied=fixture([], {...actor,actions:['inventory.stock.view']});await assert.rejects(denied.svc.inward(req,body),fail(403,'ACCESS_DENIED'));denied.noWrites();denied.done();
 const wrong=fixture([['locations_location as l','first',undefined]]);await assert.rejects(wrong.svc.inward(req,body),fail(403,'ACCESS_DENIED'));wrong.noWrites();wrong.done();
 for(const change of ['service','retiredUnit']){
  const rows=structuredClone(productScript);
  if(change==='service')rows[1][2][0].kind='SERVICE';else rows[3][2][1].active=false;
  const f=fixture([scope,lock,noReceipt,...rows]);await assert.rejects(f.svc.inward(req,body),e=>e.status===422&&e.safe.field===(change==='service'?'product':'unitId'));f.noWrites();f.done();
 }
});
test('QA04: same-key replay reads original entry only; revoked context or changed digest denied',async()=>{
 const previous={actor_id:uid,action_key:INWARD,request_key:key,location_id:a,payload_digest:changeDigest(Buffer.from(env.IDENTITY_OPERATION_HMAC_KEY,'hex'),INWARD,null,parseInwardEntry(body)),result_ref:entry,result_version:'1'};
 const f=fixture([scope,lock,['inventory_operation','first',previous],scope,['inventory_entry','first',{id:entry,number:'17',location_id:a,kind:'INWARD',occurred_at:new Date('2026-11-28T00:00:00Z')}],['inventory_entry_line','rows',[{sku_name:'Synthetic',base_qty:'24'}]]]);
 assert.equal((await f.svc.inward(req,body)).entryRef,entry);f.noWrites();f.done();
 const g=fixture([scope,lock,['inventory_operation','first',previous],scope]);await assert.rejects(g.svc.inward(req,{...body,reason:'Changed'}),fail(409,'OPERATION_CONFLICT'));g.noWrites();g.done();
 const h=fixture([['inventory_operation','first',previous],['locations_location as l','first',undefined]]);await assert.rejects(h.svc.operationStatus(req,key),fail(403,'ACCESS_DENIED'));h.noWrites();h.done();
});
test('QA05/07/11: serial and IMEI DB conflicts are safe and never reach success journal or receipt',async()=>{
 for(const constraint of ['inventory_family_serial_unique','inventory_imei_pkey']){
  const error=Object.assign(new Error('synthetic private constraint text'),{code:'23505',constraint});
  const tail=constraint==='inventory_family_serial_unique'?[['inventory_unit','inserted',error]]:[inserts('inventory_unit'),['inventory_imei','inserted',error]];
  const f=fixture([...preparedPrefix,['inventory_balance','ignored',[]],balances,...tail]);await assert.rejects(f.svc.inward(req,body),fail(409,constraint==='inventory_family_serial_unique'?'DUPLICATE_SERIAL':'DUPLICATE_IMEI'));
  assert.ok(!f.calls.some(c=>c.table==='inventory_movement'||c.table==='inventory_operation'&&c.method==='insert'));f.done();
 }
});
test('receiving products/US001-QA07: candidate checker finds actual movement by family SKU selector',async()=>{
 for(const row of [undefined,{id:entry}]){
  const f=fixture([['inventory_movement','first',row]]);
  assert.equal(await inventoryIdentityChangeChecker(family,['baseUnitId'],f.tx),row?'BLOCKED':'CLEAR');
  assert.ok(f.calls.some(c=>c.table==='products_sku'&&c.method==='where'&&c.args[0].family_id===family));f.noWrites();f.done();
 }
});
test('sorted predecessor product locks and exact conversion result retain caller line order',async()=>{
 const f=fixture(productScript);
 const rows=await prepareInventoryInward(actor,body.lines,f.tx);
 assert.deepEqual(rows.map(r=>r.baseQty),['24','1']);
 assert.deepEqual(f.calls.filter(c=>c.method==='forShare').map(c=>c.table),['products_family','products_sku','products_unit']);f.done();
});

test('QA11: staged photo actor, scope, stored state and expiry checked before any stock write',async()=>{
 const stageId=ref(12),now=new Date('2026-11-28T00:00:00Z'),stage={id:stageId,actor_id:uid,location_id:a,unit_id:null,stored_at:now,bound_at:null,expires_at:new Date('2026-11-28T00:30:00Z'),delete_claimed_at:null,deleted_at:null,storage_ref:ref(13),byte_size:5,sha256:Buffer.alloc(32)};
 const input=structuredClone(body);input.lines[1].newUnits[0].photoStageId=stageId;
 for(const invalid of [{location_id:b},{actor_id:b},{stored_at:null},{expires_at:now},{delete_claimed_at:now},{unit_id:entry}]){
  const f=fixture([scope,lock,noReceipt,['inventory_photo','rows',[{...stage,...invalid}]],['clock','raw',{rows:[{now}]}]]);
  await assert.rejects(f.svc.inward(req,input),fail(409,'INVENTORY_PHOTO_STAGE_UNAVAILABLE'));f.noWrites();f.done();
 }
 const denied=fixture([scope,lock,noReceipt],{...actor,actions:[INWARD]});await assert.rejects(denied.svc.inward(req,input),fail(403,'ACCESS_DENIED'));denied.noWrites();denied.done();
 const pre=[scope,lock,noReceipt,['inventory_photo','rows',[stage]],['clock','raw',{rows:[{now}]}]];
 const corrupt=fixture(pre,actor,{async read(){throw Error('synthetic missing bytes');}});
 await assert.rejects(corrupt.svc.inward(req,input),fail(409,'INVENTORY_PHOTO_STAGE_UNAVAILABLE'));corrupt.noWrites();corrupt.done();
 const noReader=fixture(pre);await assert.rejects(noReader.svc.inward(req,input),fail(409,'INVENTORY_PHOTO_STAGE_UNAVAILABLE'));noReader.noWrites();noReader.done();
 const g=fixture([...pre,...preparedPrefix,['inventory_photo','rows',[stage]],['clock','raw',{rows:[{now}]}],['inventory_balance','ignored',[]],balances,inserts('inventory_unit'),inserts('inventory_imei'),['clock','raw',{rows:[{now}]}],['photo-update','raw',{rowCount:0}]],actor,{async read(ref,size,hash){assert.equal(ref,stage.storage_ref);assert.equal(size,stage.byte_size);assert.deepEqual(hash,stage.sha256);return Buffer.alloc(5);}});
 await assert.rejects(g.svc.inward(req,input),fail(409,'INVENTORY_PHOTO_STAGE_UNAVAILABLE'));assert.ok(!g.calls.some(c=>c.table==='inventory_movement'||c.table==='balance-update'));g.done();
});
test('QA04/11: stale batch write and known rollback errors never reach success audit/receipt',async()=>{
 for(const result of [{rowCount:1},Object.assign(new Error('synthetic transaction conflict'),{code:'40P01'})]){
  const f=fixture([...preparedPrefix,['inventory_balance','ignored',[]],balances,inserts('inventory_unit'),inserts('inventory_imei'),['balance-update','raw',result]]);
  await assert.rejects(f.svc.inward(req,body),fail(409,result instanceof Error?'STOCK_RETRY':'STALE_RECORD'));
  assert.ok(!f.calls.some(c=>c.table==='inventory_entry'||c.table==='inventory_audit'||c.table==='inventory_operation'&&c.method==='insert'));f.done();
 }
});

test('receiving US002-QA07: inward audit failure propagates without confirmation or receipt',async()=>{
 const failure=new Error('Synthetic inward audit insertion failure');
 const f=fixture([...preparedPrefix,['inventory_balance','ignored',[]],balances,inserts('inventory_unit'),inserts('inventory_imei'),['balance-update','raw',{rowCount:2}],inserts('inventory_entry'),inserts('inventory_entry_line'),inserts('inventory_movement'),['inventory_audit','inserted',failure]]);
 await assert.rejects(f.svc.inward(req,body),e=>e===failure);assert.ok(!f.calls.some(c=>c.table==='inventory_operation'&&c.method==='insert'));f.done();
});
