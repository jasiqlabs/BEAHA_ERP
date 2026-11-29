import test from 'node:test';
import assert from 'node:assert/strict';
import {DeliveryService,D,deliveryLocationObligation} from '../src/modules/delivery/delivery-service.ts';
import {prepareForSale,createForSale} from '../src/modules/delivery/public.ts';
const ref=n=>'10000000-0000-4000-8000-'+String(n).padStart(12,'0');
const user=ref(1),role=ref(2),A=ref(3),B=ref(4),type=ref(5),customer=ref(6),photo=ref(7),key=ref(8);
const env={IDENTITY_CURSOR_HMAC_KEY:'a'.repeat(64),IDENTITY_OPERATION_HMAC_KEY:'b'.repeat(64)};
const now=new Date('2026-11-28T10:00:00Z');
const body={branchId:A,customerName:'Example',mobile:'+916000000001',address:'Flat 1',deliveryDate:'2026-11-29',typeId:type,requestKey:key};
const req={token:'fixture',csrf:'fixture'};
const copy=v=>Buffer.isBuffer(v)?Buffer.from(v):v instanceof Date?new Date(v):Array.isArray(v)?v.map(copy):v&&typeof v==='object'?Object.fromEntries(Object.entries(v).map(([k,x])=>[k,copy(x)])):v;
function fixture(){
 const actor={user:{id:user,active:true,role_id:role},role:{id:role,active:true,protected:false},policyVersion:'1',actions:[D.create,D.edit,D.photoUpload,'customers.lookup'],branches:[A]};
 let data={locations_location:[{id:A,type:'BRANCH',active:true,name:'Branch A',registration_id:null},{id:B,type:'BRANCH',active:true,name:'Branch B',registration_id:null}],locations_user_grant:[{location_id:A,user_id:user}],delivery_type:[{id:type,name:'Home',active:true,version:'1'}],customers_customer:[{id:customer,name:'Example',mobile_e164:body.mobile,mobile:body.mobile,address:null,version:'1'}],delivery_photo:[{id:photo,actor_id:user,branch_id:A,stored_at:now,bound_at:null,bound_booking_id:null,deletion_claimed_at:null,deleted_at:null,expires_at:new Date(+now+60000)}],delivery_booking:[],delivery_status_history:[],delivery_operation:[],delivery_audit:[]};
 let failAudit=false;const calls=[];
 const col=k=>k.split('.').at(-1);
 function table(t){const name=t.split(' ')[0];return name==='scope'?'locations_location':name==='customers'?'customers_customer':name;}
 function tx(t){
  const name=table(t),pred=[],chosen=[];
  const q={
   where(...args){if(typeof args[0]==='object'){const x=args[0];for(const [k,v] of Object.entries(x)){if(k==='activeOnly'){if(v)pred.push(r=>r.active);continue;}pred.push(r=>r[col(k)]===v);}}else if(args.length===2)pred.push(r=>r[col(args[0])]===args[1]);else if(args[1]==='>')pred.push(r=>r[col(args[0])]>args[2]);else throw Error('Unexpected predicate '+args);return q;},
   whereIn(k,v){pred.push(r=>(Array.isArray(v)?v:v.rows().map(x=>x[col(v.chosen.at(-1)??'id')])).includes(r[col(k)]));return q;},
   whereNull(k){pred.push(r=>r[col(k)]==null);return q;},whereNotNull(k){pred.push(r=>r[col(k)]!=null);return q;},
   select(...x){chosen.push(...x);return q;},clearSelect(){chosen.length=0;return q;},chosen,
   forShare(){calls.push([name,'share']);return q;},forUpdate(){calls.push([name,'lock']);return q;},
   rows(){const rows=data[name]??[];return rows.filter(r=>pred.every(f=>f(r)));},
   async first(){return q.rows()[0];},
   async insert(x){if(name==='delivery_audit'&&failAudit)throw Error('synthetic audit failure');if(name==='delivery_type'&&data[name].some(r=>r.name.toLowerCase()===x.name.toLowerCase()))throw Object.assign(Error('duplicate'),{code:'23505',constraint:'delivery_type_name_key_key'});data[name].push(copy(x));calls.push([name,'insert']);},
   async update(x){const rows=q.rows();for(const row of rows)Object.assign(row,copy(x));calls.push([name,'update']);return rows.length;},
   then(resolve,reject){return Promise.resolve(q.rows()).then(resolve,reject);}
  };
  if(t==='scope')pred.push(r=>actor.branches.includes(r.id));
  return q;
 }
 tx.raw=async(sql)=>{if(sql.includes('advisory')){calls.push(['operation','lock']);return {rows:[]};}return {rows:[{now}]};};
 const auth={authorize:async(_token,opts,work)=>{if(opts.actions?.some(x=>!actor.actions.includes(x)))throw Object.assign(Error('denied'),{status:403});const original=copy(data);try{return await work(tx,actor);}catch(e){data=original;throw e;}}};
 return {actor,tx,calls,transaction:work=>auth.authorize(req.token,{},work),service:new DeliveryService(auth,env),get data(){return data;},failAudit(){failAudit=true;}};
}
test('manual booking binds only current stored stage, writes history/receipt/audit once and safely replays',async()=>{
 const f=fixture(),x={...body,photoStageId:photo};const r=await f.service.create(req,x);assert.equal(r.resultVersion,'1');assert.equal(f.data.delivery_booking.length,1);assert.equal(f.data.delivery_booking[0].customer_id,null);assert.equal(f.data.delivery_booking[0].state,'PENDING');assert.equal(f.data.delivery_photo[0].bound_booking_id,r.resultRef);assert.equal(f.data.delivery_status_history.length,1);assert.equal(f.data.delivery_operation.length,1);assert.equal(f.data.delivery_audit.length,1);
 assert.deepEqual(await f.service.create(req,x),r);assert.equal(f.data.delivery_booking.length,1);assert.equal(f.data.delivery_status_history.length,1);
 await assert.rejects(f.service.create(req,{...x,address:'Different address'}),e=>e.status===409);assert.equal(f.data.delivery_booking.length,1);
 assert.deepEqual(await f.service.operation(req,key,D.create),r);assert.equal(await deliveryLocationObligation(A,f.tx),'BLOCKED');assert.equal(await deliveryLocationObligation(B,f.tx),'CLEAR');
});
test('invalid scope, type, selected identity and photo stage do not write booking or history',async()=>{
 const f=fixture();await assert.rejects(f.service.create(req,{...body,branchId:B}),e=>e.status===403);f.data.delivery_type[0].active=false;await assert.rejects(f.service.create(req,body),e=>e.status===422);f.data.delivery_type[0].active=true;
 await assert.rejects(f.service.create(req,{...body,customerId:customer,customerName:'Changed'}),e=>e.status===422);
 f.data.delivery_photo[0].deletion_claimed_at=now;await assert.rejects(f.service.create(req,{...body,photoStageId:photo}),e=>e.status===409);
 assert.equal(f.data.delivery_booking.length,0);assert.equal(f.data.delivery_operation.length,0);assert.equal(f.data.delivery_status_history.length,0);
});
test('pending edits preserve identity and prior attachment; removal needs upload permission, dispatched immutable',async()=>{
 const f=fixture(),r=await f.service.create(req,{...body,customerId:customer,photoStageId:photo});
 const p=await f.service.edit(req,r.resultRef,{expectedVersion:'1',requestKey:ref(9),deliveryDate:'2026-12-01'});assert.equal(p.resultVersion,'2');assert.equal(f.data.delivery_booking[0].photo_id,photo);assert.equal(f.data.delivery_booking[0].customer_id,customer);
 f.actor.actions=f.actor.actions.filter(x=>x!==D.photoUpload);await assert.rejects(f.service.edit(req,r.resultRef,{expectedVersion:'2',requestKey:ref(10),photoStageId:null}),e=>e.status===403);assert.equal(f.data.delivery_booking[0].photo_id,photo);
 f.actor.actions.push(D.photoUpload);await f.service.edit(req,r.resultRef,{expectedVersion:'2',requestKey:ref(10),photoStageId:null});assert.equal(f.data.delivery_booking[0].photo_id,null);assert.equal(f.data.delivery_photo[0].bound_booking_id,r.resultRef);
 f.data.delivery_booking[0].state='DISPATCHED';await assert.rejects(f.service.edit(req,r.resultRef,{expectedVersion:'3',requestKey:ref(11),address:'Other'}),e=>e.status===422);assert.equal(f.data.delivery_booking[0].address,'Flat 1');
});
test('rollback fixture restores booking, stage and evidence after late audit failure',async()=>{
 const f=fixture();f.failAudit();await assert.rejects(f.service.create(req,{...body,photoStageId:photo}),/synthetic audit failure/);assert.equal(f.data.delivery_booking.length,0);assert.equal(f.data.delivery_photo[0].bound_at,null);assert.equal(f.data.delivery_status_history.length,0);assert.equal(f.data.delivery_operation.length,0);
});
test('type management is protected; duplicate normalized label, stale revision and revoked booking replay denied',async()=>{
 const f=fixture();f.actor.actions.push(D.typeManage);await assert.rejects(f.service.saveType(req,null,{name:'Pickup',requestKey:ref(10)}),e=>e.status===403);f.actor.role.protected=true;
 const r=await f.service.saveType(req,null,{name:'Pickup',requestKey:ref(10),active:true});assert.equal(r.resultVersion,'1');await assert.rejects(f.service.saveType(req,null,{name:'pickup',requestKey:ref(11)}),e=>e.status===409);
 await f.service.saveType(req,r.resultRef,{name:'Pickup',active:false,expectedVersion:'1',requestKey:ref(12)});await assert.rejects(f.service.saveType(req,r.resultRef,{name:'Pickup',active:true,expectedVersion:'1',requestKey:ref(13)}),e=>e.status===409);
 f.actor.role.protected=false;await f.service.create(req,body);f.actor.branches=[B];f.data.locations_user_grant=[{location_id:B,user_id:user}];await assert.rejects(f.service.operation(req,key,D.create),e=>e.status===403||e.status===404);
});

test('state transitions are legal, versioned, recorded once and resolve original retry',async()=>{
 const f=fixture(),r=await f.service.create(req,body);f.actor.actions.push(D.dispatch,D.deliver);
 const x={expectedVersion:'1',requestKey:ref(20)};await assert.rejects(f.service.transition(req,r.resultRef,x,'DELIVERED'),e=>e.status===422);
 const d=await f.service.transition(req,r.resultRef,x,'DISPATCHED');assert.equal(d.resultVersion,'2');assert.deepEqual(await f.service.transition(req,r.resultRef,x,'DISPATCHED'),d);assert.deepEqual(await f.service.operation(req,x.requestKey,D.dispatch),d);
 await assert.rejects(f.service.transition(req,r.resultRef,{expectedVersion:'1',requestKey:ref(21)},'DISPATCHED'),e=>e.status===409);
 const end=await f.service.transition(req,r.resultRef,{expectedVersion:'2',requestKey:ref(22)},'DELIVERED');assert.equal(end.resultVersion,'3');assert.deepEqual(f.data.delivery_status_history.map(x=>[x.from_state,x.to_state]),[[null,'PENDING'],['PENDING','DISPATCHED'],['DISPATCHED','DELIVERED']]);assert.equal(f.data.delivery_audit.length,3);assert.equal(f.data.delivery_operation.length,3);assert.equal(await deliveryLocationObligation(A,f.tx),'CLEAR');
});
test('state action and branch authority are rechecked, late audit failure rolls state and history back',async()=>{
 const f=fixture(),r=await f.service.create(req,body),x={expectedVersion:'1',requestKey:ref(20)};
 await assert.rejects(f.service.transition(req,r.resultRef,x,'DISPATCHED'),e=>e.status===403);f.actor.actions.push(D.dispatch);f.actor.branches=[B];f.data.locations_user_grant=[{location_id:B,user_id:user}];await assert.rejects(f.service.transition(req,r.resultRef,x,'DISPATCHED'),e=>e.status===403||e.status===404);f.actor.branches=[A];f.data.locations_user_grant=[{location_id:A,user_id:user}];f.failAudit();await assert.rejects(f.service.transition(req,r.resultRef,x,'DISPATCHED'),/synthetic audit failure/);assert.equal(f.data.delivery_booking[0].state,'PENDING');assert.equal(f.data.delivery_booking[0].version,'1');assert.equal(f.data.delivery_status_history.length,1);assert.equal(f.data.delivery_operation.length,1);
});

function saleInput(f,overrides={}){return {actor:f.actor,saleRef:ref(30),branchId:A,customerSnapshot:{id:customer,name:'Example',mobile:body.mobile},address:body.address,deliveryDate:body.deliveryDate,typeId:type,photoStageId:photo,requestKey:ref(31),...overrides};}
test('sale participant uses same prelocked transaction, creates one booking, and replays after edits',async()=>{
 const f=fixture();f.actor.actions.push('sales.pos.complete');
 const v=saleInput(f);
 const receipt=await f.transaction(async tx=>{const ticket=await prepareForSale(v,tx,env);assert.equal(f.data.delivery_booking.length,0);const first=await createForSale(ticket,tx);assert.deepEqual(await createForSale(ticket,tx),first);return first;});
 assert.equal(f.data.delivery_booking.length,1);assert.equal(f.data.delivery_booking[0].source_sale_ref,v.saleRef);assert.equal(f.data.delivery_operation[0].action_key,'sales.pos.complete');assert.equal(f.data.delivery_status_history.length,1);assert.equal(f.data.delivery_photo[0].bound_booking_id,receipt.resultRef);
 await f.service.edit(req,receipt.resultRef,{expectedVersion:'1',requestKey:ref(32),customerId:null,customerName:'Manual contact',mobile:body.mobile});
 assert.deepEqual(await f.transaction(async tx=>createForSale(await prepareForSale(v,tx,env),tx)),receipt);assert.equal(f.data.delivery_booking.length,1);assert.equal(f.data.delivery_status_history.length,1);
 await assert.rejects(f.transaction(async tx=>prepareForSale({...v,address:'Changed'},tx,env)),e=>e.status===409);
});
test('sale participant rejects missing permission, wrong branch, forged ticket and rolls back with caller',async()=>{
 const f=fixture(),v=saleInput(f);
 await assert.rejects(f.transaction(tx=>prepareForSale(v,tx,env)),e=>e.status===403);f.actor.actions.push('sales.pos.complete');
 await assert.rejects(f.transaction(tx=>prepareForSale({...v,branchId:B},tx,env)),e=>e.status===403);
 await assert.rejects(createForSale({saleRef:v.saleRef},f.tx),e=>e.status===403);
 await assert.rejects(f.transaction(async tx=>{const ticket=await prepareForSale(v,tx,env);await assert.rejects(createForSale(ticket,()=>{}),e=>e.status===403);await createForSale(ticket,tx);throw Error('caller rollback');}),/caller rollback/);
 assert.equal(f.data.delivery_booking.length,0);assert.equal(f.data.delivery_photo[0].bound_at,null);assert.equal(f.data.delivery_status_history.length,0);assert.equal(f.data.delivery_operation.length,0);assert.equal(f.data.delivery_audit.length,0);
});
