import test from 'node:test';
import assert from 'node:assert/strict';
import {InventorySerialService,photoEligible,serialStateLabel,SERIAL_VIEW,SERIAL_LOOKUP,PHOTO_VIEW,PHOTO_EDIT,PHOTO_UPLOAD} from '../src/modules/inventory/inventory-serial-service.ts';
import {changeDigest} from '../src/modules/identity/public.ts';
import {ApiFault} from '../src/platform/http-fault.ts';
// Actual serial owner functions with scripted query/identity/storage boundaries; no real SQL or transaction claim.
const ref=n=>'10000000-0000-4000-8000-'+String(n).padStart(12,'0');
const loc=ref(1),other=ref(2),uid=ref(3),unit=ref(4),sku=ref(5),family=ref(6),stage=ref(7),key=ref(8),oldPhoto=ref(9),storage=ref(10);
const now=new Date('2026-11-28T00:00:00Z'),req={token:'synthetic',csrf:'synthetic'},env={IDENTITY_CURSOR_HMAC_KEY:'a'.repeat(64),IDENTITY_OPERATION_HMAC_KEY:'b'.repeat(64)},actions=[SERIAL_VIEW,SERIAL_LOOKUP,PHOTO_VIEW,PHOTO_EDIT,PHOTO_UPLOAD,'inventory.movement.view'];
const location={id:loc,name:'Warehouse',type:'WAREHOUSE'},row={id:unit,sku_id:sku,serial_display:'Synthetic',serial_key:'synthetic',state:'AVAILABLE',unavailable_reason:null,location_id:loc,version:'1',product_name:'Phone',item_code:'P1',location_label:'Warehouse'};
const staged={id:stage,actor_id:uid,location_id:loc,unit_id:null,bound_at:null,stored_at:now,delete_claimed_at:null,deleted_at:null,expires_at:new Date(+now+60000),storage_ref:storage,byte_size:4,sha256:Buffer.alloc(32),content_type:'image/jpeg'};
const body={stageId:stage,expectedVersion:'1',requestKey:key};
const fail=(status,code)=>e=>e instanceof ApiFault&&e.status===status&&e.safe.code===code;
function fixture(script,opts={}){
 const pending=[...script],calls=[];let depth=0,reads=0,authCount=0;
 function terminal(table,method,args=[]){calls.push({table,method,args});const next=pending.shift();assert.ok(next,'Unexpected '+table+' '+method);assert.equal(table,next[0]);assert.equal(method,next[1]);if(next[2] instanceof Error)throw next[2];return next[2];}
 function tx(table){const q={};for(const method of ['join','where','whereIn','orWhere','orWhereIn','andWhere','whereRaw','orWhereRaw','whereNull','select','clearSelect','orderBy','limit','forShare','forUpdate','clone','as'])q[method]=(...args)=>{calls.push({table,method,args});if(typeof args[0]==='function')args[0].call(q);return q;};q.first=async()=>terminal(table,'first');q.update=async patch=>terminal(table,'update',[patch]);q.insert=async patch=>terminal(table,'insert',[patch]);q.then=(yes,no)=>Promise.resolve().then(()=>terminal(table,'rows')).then(yes,no);return q;}
 tx.raw=async(sql,args=[])=>terminal(sql.startsWith('SELECT pg_advisory')?'advisory':'clock','raw',[sql,args]);
 const auth={async authorize(token,o,work){assert.equal(token,req.token);authCount++;const granted=opts.actions??actions;if(o.actions?.some(a=>!granted.includes(a))||authCount===opts.revokeAt)throw new ApiFault(403,{code:'ACCESS_DENIED',message:'Denied'});if(o.mutation)assert.equal(o.csrf,req.csrf);depth++;try{return await work(tx,{user:{id:uid},role:{protected:false},actions:granted,policyVersion:'1'});}finally{depth--;}}};
 const images={async read(){assert.equal(depth,0,'provider read inside transaction');reads++;if(opts.badBytes)throw Error('corrupt');return Buffer.from('jpeg');}};
 return {svc:new InventorySerialService(auth,env,images),calls,reads:()=>reads,done(){assert.deepEqual(pending,[]);},noWrites(){assert.ok(!calls.some(c=>c.method==='update'||c.method==='insert'));}};
}
const scope=['locations_location as l','rows',[location]],unitRead=['inventory_unit as u','first',row],locationLock=['locations_location as l','first',location],lock=['advisory','raw',{}],receipt=['inventory_operation','first',undefined],clock=['clock','raw',{rows:[{now}]}];
const pre=[locationLock,lock,receipt,scope,unitRead,['inventory_photo','first',staged],clock];
const product=[['products_sku','first',{family_id:family}],['products_family','first',{id:family,kind:'GOODS',serialized:true,active:true,version:'1',base_unit_id:ref(11)}],['products_sku','first',{id:sku,active:true,version:'1'}]];
const finalPrefix=[locationLock,lock,receipt,scope,unitRead,...product,['inventory_photo','first',staged],clock,['inventory_unit','first',row],clock];
const writes=[['inventory_photo','update',1],['inventory_photo','update',1],['inventory_unit','update',1],['inventory_audit','insert',1],['inventory_operation','insert',1]];
test('QA01/08 scoped exact IMEI and ambiguous serial projections use one row per physical unit',async()=>{
 const two={...row,id:ref(12),product_name:'Other family'};
 const f=fixture([scope,['inventory_unit as u','rows',[row,two]],['inventory_imei','rows',[{unit_id:unit,imei:'000000000000001'},{unit_id:unit,imei:'000000000000002'}]],['inventory_photo','rows',[{unit_id:unit}]]]);const r=await f.svc.list(req,{locationIds:loc,search:' synthetic '});assert.equal(r.items.length,2);assert.equal(r.items[0].imeis.length,2);assert.equal(r.items[0].photoAvailable,true);assert.equal(r.items[1].photoAvailable,false);assert.ok(!('sku_id' in r.items[0]));assert.ok(f.calls.some(c=>c.method==='whereRaw'&&c.args[0]==='u.serial_key=lower(?)'&&c.args[1][0]==='synthetic'));f.done();
 const g=fixture([scope,['inventory_unit as u','rows',[row]],['inventory_imei','rows',[{unit_id:unit,imei:'000000000000001'}]],['inventory_photo','rows',[]]]);assert.equal((await g.svc.list(req,{locationIds:loc,search:'000000000000001'})).items[0].unitRef,unit);assert.ok(g.calls.some(c=>c.table==='inventory_imei'&&c.method==='where'&&c.args[0].imei==='000000000000001'));g.done();
});
test('QA02/03/05 direct denied scope, missing action and absent unit do not read private bytes',async()=>{
 const f=fixture([['locations_location as l','rows',[]]]);await assert.rejects(f.svc.detail(req,unit,{locationId:other}),fail(403,'ACCESS_DENIED'));f.done();
 const g=fixture([scope,['inventory_unit as u','first',undefined]]);await assert.rejects(g.svc.photo(req,unit,{locationId:loc}),fail(404,'NOT_FOUND'));assert.equal(g.reads(),0);g.done();
 const h=fixture([],{actions:[SERIAL_VIEW]});await assert.rejects(h.svc.photo(req,unit,{locationId:loc}),fail(403,'ACCESS_DENIED'));await assert.rejects(h.svc.list(req,{locationIds:loc,search:'synthetic'}),fail(403,'ACCESS_DENIED'));await assert.rejects(h.svc.replace(req,unit,{locationId:loc},body),fail(403,'ACCESS_DENIED'));h.noWrites();h.done();
 const i=fixture([scope,unitRead,['inventory_imei','rows',[]]],{actions:[SERIAL_VIEW]});const r=await i.svc.detail(req,unit,{locationId:loc});assert.equal(r.photoAvailable,false);assert.deepEqual(r.allowedActions,[SERIAL_VIEW]);i.done();
});
test('QA04/05 photo read reauthorizes after storage access and detects replacement/revocation',async()=>{
 const photo={...staged,id:oldPhoto,unit_id:unit,bound_at:now};const current=[scope,unitRead,['inventory_photo','first',photo]];
 const f=fixture([...current,...current]);assert.equal((await f.svc.photo(req,unit,{locationId:loc})).bytes.toString(),'jpeg');assert.equal(f.reads(),1);f.done();
 const g=fixture([...current,scope,unitRead,['inventory_photo','first',{...photo,id:ref(13)}]]);await assert.rejects(g.svc.photo(req,unit,{locationId:loc}),fail(409,'STALE_RECORD'));g.done();
 const h=fixture(current,{revokeAt:2});await assert.rejects(h.svc.photo(req,unit,{locationId:loc}),fail(403,'ACCESS_DENIED'));h.done();
});
test('QA09 replacement checks stage bytes outside transaction, retires old photo, binds once and records version/audit/receipt',async()=>{
 const f=fixture([...pre,...finalPrefix,...writes]);const r=await f.svc.replace(req,unit,{locationId:loc},body);assert.deepEqual(r,{resultRef:unit,resultVersion:'2',state:'CONFIRMED'});assert.equal(f.reads(),1);const updates=f.calls.filter(c=>c.method==='update');assert.deepEqual(updates[0].args[0],{current:false});assert.deepEqual(updates[1].args[0],{unit_id:unit,bound_at:now,current:true});assert.equal(updates[2].args[0].version,'2');assert.equal(f.calls.filter(c=>c.table==='inventory_audit'&&c.method==='insert').length,1);f.done();
});
test('QA04 replay status returns original version; changed payload and stale unit reject',async()=>{
 const previous={location_id:loc,result_ref:unit,result_version:'2',payload_digest:changeDigest(Buffer.from(env.IDENTITY_OPERATION_HMAC_KEY,'hex'),PHOTO_EDIT,unit,{...body,locationId:loc})};
 const f=fixture([locationLock,lock,['inventory_operation','first',previous],scope,unitRead]);assert.equal((await f.svc.replace(req,unit,{locationId:loc},body)).resultVersion,'2');assert.equal(f.reads(),0);f.noWrites();f.done();
 const g=fixture([locationLock,lock,['inventory_operation','first',previous],scope,unitRead]);await assert.rejects(g.svc.replace(req,unit,{locationId:loc},{...body,stageId:ref(14)}),fail(409,'OPERATION_CONFLICT'));g.noWrites();g.done();
 const h=fixture([['inventory_operation','first',previous],scope,unitRead]);assert.equal((await h.svc.operation(req,key)).state,'CONFIRMED');h.done();
 const i=fixture([...pre,...finalPrefix.slice(0,-2),['inventory_unit','first',{...row,version:'3'}]]);await assert.rejects(i.svc.replace(req,unit,{locationId:loc},body),fail(409,'STALE_RECORD'));i.noWrites();i.done();
});
test('QA10 disallowed state, stage mismatch/expiry/claim, corrupt bytes are denied before write',async()=>{
 for(const [state,reason,label] of [['AVAILABLE',null,'Available'],['UNAVAILABLE','DAMAGED_RETURN','Damaged — retained'],['SOLD',null,'Sold'],['IN_TRANSIT',null,'In transit'],['UNAVAILABLE','MANUAL_REMOVAL','Removed'],['UNAVAILABLE','SUPPLIER_RETURN','Returned to supplier']]){const u={state,unavailable_reason:reason};assert.equal(serialStateLabel(u),label);assert.equal(photoEligible(u),state==='AVAILABLE'||reason==='DAMAGED_RETURN');if(!photoEligible(u)){const f=fixture([locationLock,lock,receipt,scope,['inventory_unit as u','first',{...row,...u}]]);await assert.rejects(f.svc.replace(req,unit,{locationId:loc},body),fail(403,'ACCESS_DENIED'));f.noWrites();f.done();}}
 for(const bad of [{...staged,location_id:other},{...staged,actor_id:other},{...staged,expires_at:now},{...staged,delete_claimed_at:now}]){const f=fixture([...pre.slice(0,-2),['inventory_photo','first',bad],clock]);await assert.rejects(f.svc.replace(req,unit,{locationId:loc},body),fail(409,'INVENTORY_PHOTO_STAGE_UNAVAILABLE'));f.noWrites();f.done();}
 const f=fixture(pre,{badBytes:true});await assert.rejects(f.svc.replace(req,unit,{locationId:loc},body),fail(409,'INVENTORY_PHOTO_STAGE_UNAVAILABLE'));f.noWrites();f.done();
});
