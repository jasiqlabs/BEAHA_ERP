import test from 'node:test';
import assert from 'node:assert/strict';
import {CustomerService} from '../src/modules/customers/customer-service.ts';
import {resolveCustomer,customerSnapshot} from '../src/modules/customers/public.ts';
import {CUSTOMER_ACTION as A} from '../src/modules/customers/customer-policy.ts';
import {parseCustomerCreate,parseCustomerEdit} from '../src/modules/customers/customer-input.ts';
import {changeDigest} from '../src/modules/identity/public.ts';
import {ApiFault} from '../src/platform/http-fault.ts';

// Scripted query adapter: actual customer service and public scope policy, not PostgreSQL,
// session authentication, transaction isolation, rollback or HTTP runtime evidence.
const id=n=>'10000000-0000-4000-8000-'+String(n).padStart(12,'0');
const uid=id(1),a=id(2),b=id(3),customer=id(4),key=id(5);
const req={token:'synthetic-session',csrf:'synthetic-csrf'};
const env={IDENTITY_CURSOR_HMAC_KEY:'a'.repeat(64),IDENTITY_OPERATION_HMAC_KEY:'b'.repeat(64)};
const actor=actions=>({user:{id:uid},role:{protected:false},policyVersion:'1',actions});
const location=(locationId,type='BRANCH')=>({id:locationId,type,name:'Synthetic branch',active:true,registration_id:null});
const row={id:customer,name:'Synthetic buyer',mobile_e164:'+916000000001',address:'Synthetic address',version:'1'};
const masked={id:customer,name:row.name,mobileDisplay:'+91 ••••••0001'};
const create={locationId:a,requestKey:key,name:' Synthetic buyer ',mobile:'60000-00001',address:' Synthetic address '};
const edit={locationId:a,requestKey:key,expectedVersion:'1',name:'Revised'};
const scope=(value=location(a))=>['locations_location as l','first',value];
const failure=(status,code)=>e=>e instanceof ApiFault&&e.status===status&&e.safe.code===code;
const duplicate=()=>Object.assign(new Error('synthetic constraint failure'),{code:'23505',constraint:'customers_mobile_unique'});
const receipt=(action,target,input,locationId=a)=>({actor_id:uid,action_key:action,request_key:key,payload_digest:changeDigest(Buffer.from(env.IDENTITY_OPERATION_HMAC_KEY,'hex'),action,target,input),result_ref:customer,result_version:'1',location_id:locationId});
function fixture(current,script=[]){
 const pending=[...script],calls=[],authorization=[];
 function terminal(table,method,args=[]){
  calls.push({table,method,args});const next=pending.shift();assert.ok(next,'Unexpected query: '+table+' '+method);assert.equal(table,next[0]);assert.equal(method,next[1]);if(next[2] instanceof Error)throw next[2];return typeof next[2]==='function'?next[2](calls,args):next[2];
 }
 function tx(table){
  const q={};
  for(const method of ['where','whereIn','whereRaw','select','orderBy','orderByRaw','limit','forUpdate','forShare'])q[method]=(...args)=>{calls.push({table,method,args});return q;};
  q.first=async()=>terminal(table,'first');q.insert=async(...args)=>terminal(table,'insert',args);q.update=async(...args)=>terminal(table,'update',args);
  q.then=(resolve,reject)=>Promise.resolve().then(()=>terminal(table,'rows')).then(resolve,reject);return q;
 }
 tx.raw=(sql,args=[])=>sql.startsWith('INSERT INTO customers_lookup_window')?terminal('lookup-window','raw',[sql,args]):sql.startsWith('SELECT pg_advisory_xact_lock')?terminal('operation-lock','raw',[sql,args]):{sql,args};
 tx.fn={now:()=>({syntheticTime:true})};
 const auth={async authorize(token,options,work){assert.equal(token,req.token);authorization.push(options);if(options.actions?.some(action=>!current.actions.includes(action)))throw new ApiFault(403,{code:'ACCESS_DENIED',message:'Access denied.'});if(options.mutation)assert.equal(options.csrf,req.csrf);return work(tx,current);}};
 return {service:new CustomerService(auth,env),tx,calls,authorization,done(){assert.deepEqual(pending,[]);},noWrites(){assert.ok(!calls.some(c=>['insert','update'].includes(c.method)));}};
}
const lock=['operation-lock','raw',{}];
const missingReceipt=['customers_operation','first',undefined];
test('US001 QA01/02: normalized create writes one identity, audit and original receipt; duplicate is safe',async()=>{
 const f=fixture(actor([A.create]),[scope(),lock,missingReceipt,['customers_customer','insert',[]],['customers_audit','insert',[]],['customers_operation','insert',[]],['customers_customer','first',calls=>({...row,id:calls.find(c=>c.table==='customers_customer'&&c.method==='insert').args[0].id})]]);
 const result=await f.service.create(req,create);
 const writes=f.calls.filter(c=>c.method==='insert');
 assert.equal(writes.length,3);assert.deepEqual(writes.map(c=>c.table),['customers_customer','customers_audit','customers_operation']);
 assert.equal(writes[0].args[0].mobile_e164,row.mobile_e164);assert.equal(writes[0].args[0].name,row.name);assert.equal(writes[0].args[0].created_location_id,a);
 assert.equal(writes[2].args[0].result_ref,result.resultRef);assert.equal(writes[2].args[0].location_id,a);
 assert.equal(result.resultVersion,'1');assert.equal(result.customer.id,result.resultRef);assert.equal(Object.hasOwn(result.customer,'address'),false);assert.equal(Object.hasOwn(result.customer,'mobile'),false);assert.equal(f.authorization[0].mutation,true);f.done();
 const dup=fixture(actor([A.create]),[scope(),lock,missingReceipt,['customers_customer','insert',duplicate()]]);
 await assert.rejects(dup.service.create(req,create),failure(409,'DUPLICATE_CUSTOMER_MOBILE'));assert.equal(dup.calls.filter(c=>c.method==='insert').length,1);dup.done();
});
test('US001 QA03/06 and US002 QA03: action and current branch denial precede owner reads/writes',async()=>{
 const f=fixture(actor([A.lookup]));
 await assert.rejects(f.service.list(req,{locationId:a}),failure(403,'ACCESS_DENIED'));
 await assert.rejects(f.service.create(req,create),failure(403,'ACCESS_DENIED'));
 await assert.rejects(f.service.edit(req,customer,edit),failure(403,'ACCESS_DENIED'));f.noWrites();f.done();
 for(const visible of [undefined,location(a,'WAREHOUSE'),{...location(a),active:false}]){
  const g=fixture(actor([A.create]),[scope(visible===undefined?null:visible)]);
  await assert.rejects(g.service.create(req,create),failure(403,'ACCESS_DENIED'));g.noWrites();g.done();
  assert.ok(g.calls.some(c=>c.table==='locations_user_grant'&&c.method==='where'&&c.args[0].user_id===uid));
 }
});
test('US001 QA05/06: exact lookup rate admission before minimal customer query',async()=>{
 const rate=['lookup-window','raw',{rows:[{count:1}]}];
 const f=fixture(actor([A.lookup]),[scope(),rate,rate,['customers_customer','first',row]]);
 assert.deepEqual(await f.service.lookup(req,{locationId:a,mobile:'+91 60000-00001'},'127.0.0.1'),masked);
 assert.ok(f.calls.some(c=>c.table==='customers_customer'&&c.method==='where'&&c.args[0].mobile_e164===row.mobile_e164));f.noWrites();f.done();
 const limited=fixture(actor([A.lookup]),[scope(),['lookup-window','raw',{rows:[]}]]);
 await assert.rejects(limited.service.lookup(req,{locationId:a,mobile:'6000000001'},'127.0.0.1'),failure(429,'CUSTOMER_LOOKUP_LIMIT'));assert.ok(!limited.calls.some(c=>c.table==='customers_customer'));limited.done();
});
test('US001 QA04: same-key create replay returns original revision and rejects changed payload',async()=>{
 const previous=receipt(A.create,null,parseCustomerCreate(create));
 const f=fixture(actor([A.create]),[scope(),lock,['customers_operation','first',previous],scope(),['customers_customer','first',{...row,version:'2'}]]);
 const r=await f.service.create(req,create);assert.equal(r.customer,null);assert.equal(r.resultRef,customer);assert.equal(r.resultVersion,'1');f.noWrites();f.done();
 const g=fixture(actor([A.create]),[scope(),lock,['customers_operation','first',previous],scope()]);
 await assert.rejects(g.service.create(req,{...create,name:'Changed'}),failure(409,'OPERATION_CONFLICT'));g.noWrites();g.done();
});
test('US002 QA01/02/05/06: locked versioned edit and separate correction audit',async()=>{
 const f=fixture(actor([A.edit]),[scope(),lock,missingReceipt,['customers_customer','first',row],['customers_customer','update',1],['customers_audit','insert',[]],['customers_operation','insert',[]]]);
 assert.equal((await f.service.edit(req,customer,edit)).resultVersion,'2');
 assert.ok(f.calls.some(c=>c.table==='customers_customer'&&c.method==='forUpdate'));
 const updated=f.calls.find(c=>c.method==='update');assert.equal(updated.args[0].version,'2');assert.equal(updated.args[0].name,'Revised');assert.equal(Object.hasOwn(updated.args[0],'mobile_e164'),false);f.done();
 const stale=fixture(actor([A.edit]),[scope(),lock,missingReceipt,['customers_customer','first',{...row,version:'2'}]]);
 await assert.rejects(stale.service.edit(req,customer,edit),failure(409,'STALE_RECORD'));stale.noWrites();stale.done();
 const correction={locationId:a,requestKey:key,expectedVersion:'1',mobile:'6000000044'};
 const g=fixture(actor([A.correct]),[scope(),lock,missingReceipt,['customers_customer','first',row],['customers_customer','update',1],['customers_audit','insert',[]],['customers_operation','insert',[]]]);
 assert.equal((await g.service.correctMobile(req,customer,correction)).resultVersion,'2');
 const audit=JSON.parse(g.calls.find(c=>c.table==='customers_audit'&&c.method==='insert').args[0].changed_fields);assert.equal(audit.previousMobile,masked.mobileDisplay);assert.equal(audit.newMobile,'+91 ••••••0044');assert.ok(!JSON.stringify(audit).includes(row.mobile_e164));g.done();
 const dup=fixture(actor([A.correct]),[scope(),lock,missingReceipt,['customers_customer','first',row],['customers_customer','update',duplicate()]]);
 await assert.rejects(dup.service.correctMobile(req,customer,correction),failure(409,'DUPLICATE_CUSTOMER_MOBILE'));assert.ok(!dup.calls.some(c=>c.method==='insert'));dup.done();
});
test('US002 QA04/08: original branch reauthorization before status or replay disclosure',async()=>{
 const previous=receipt(A.edit,customer,parseCustomerEdit(edit));
 const f=fixture(actor([A.edit]),[['customers_operation','first',previous],scope(null)]);
 await assert.rejects(f.service.operationStatus(req,key,{action:A.edit}),failure(403,'ACCESS_DENIED'));f.noWrites();f.done();
 const g=fixture(actor([A.edit]),[scope(location(b)),lock,['customers_operation','first',previous],scope(null)]);
 await assert.rejects(g.service.edit(req,customer,{...edit,locationId:b}),failure(403,'ACCESS_DENIED'));g.noWrites();g.done();
});
test('US002 QA07 / US003 QA01-03: specific detail and receiving facade keep fields and scopes separate',async()=>{
 const f=fixture(actor([A.edit]),[scope(),['customers_customer','first',row]]);
 const result=await f.service.detail(req,customer,{locationId:a});assert.deepEqual(result,{...masked,version:'1',allowedActions:[A.edit],address:row.address});f.done();
 const purpose='sales.pos.complete',allowed=actor([A.lookup,purpose]);
 const g=fixture(allowed,[scope(),['customers_customer','first',row],scope(),['customers_customer','first',row]]);
 assert.deepEqual(await resolveCustomer(allowed,a,customer,g.tx,purpose),masked);
 assert.deepEqual(await customerSnapshot(allowed,a,customer,g.tx,purpose),{id:customer,name:row.name,mobile:row.mobile_e164,address:row.address,version:'1'});
 assert.ok(g.calls.some(c=>c.table==='customers_customer'&&c.method==='forShare'));g.done();
 const h=fixture(actor([A.lookup]));await assert.rejects(resolveCustomer(actor([A.lookup]),a,customer,h.tx,purpose),failure(403,'ACCESS_DENIED'));h.done();
 const wrong=fixture(allowed,[scope(null)]);await assert.rejects(customerSnapshot(allowed,b,customer,wrong.tx,purpose),failure(403,'ACCESS_DENIED'));wrong.done();
});

test('authorized directory adds address and creation time in its existing bounded query; other contexts denied',async()=>{
 const created_at=new Date('2026-12-16T03:30:00.000Z');
 const f=fixture(actor([A.view]),[scope(),['customers_customer','rows',[{...row,created_at,name_key:row.name.toLowerCase()}]]]);
 const page=await f.service.list(req,{locationId:a});
 assert.deepEqual(page,{items:[{...masked,address:row.address,createdAt:created_at.toISOString()}],nextCursor:null});
 const selects=f.calls.filter(c=>c.table==='customers_customer'&&c.method==='select');
 assert.equal(selects.length,1);assert.ok(selects[0].args.includes('address'));assert.ok(selects[0].args.includes('created_at'));
 assert.ok(f.calls.some(c=>c.table==='customers_customer'&&c.method==='limit'));f.noWrites();f.done();
 for(const loc of [null,location(a,'WAREHOUSE')]){
  const g=fixture(actor([A.view]),[scope(loc)]);
  await assert.rejects(g.service.list(req,{locationId:a}),failure(403,'ACCESS_DENIED'));
  assert.ok(!g.calls.some(c=>c.table==='customers_customer'));g.noWrites();g.done();
 }
 const h=fixture(actor([A.lookup]));
 await assert.rejects(h.service.list(req,{locationId:a}),failure(403,'ACCESS_DENIED'));h.noWrites();h.done();
});
