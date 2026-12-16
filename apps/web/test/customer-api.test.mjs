import test from 'node:test';
import assert from 'node:assert/strict';
import {customerApi,C,validMobile} from '../src/modules/customers/customer-api.ts';
const id='10000000-0000-4000-8000-000000000001',key='10000000-0000-4000-8000-000000000002';
const minimal={id,name:'Synthetic Customer',mobileDisplay:'+91 ••••••0001'};
const receipt={state:'CONFIRMED',resultRef:id,resultVersion:'1'};
async function mock(body,status,work){const original=globalThis.fetch;let call;globalThis.fetch=async(url,init)=>{call={url,init};return new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json'}});};try{await work(()=>call);}finally{globalThis.fetch=original;}}
test('lookup normalizes input eligibility and preserves explicit no match',async()=>{assert.equal(validMobile('+91 90000-00001'),true);assert.equal(validMobile('9000'),false);await mock(null,200,async call=>{assert.equal(await customerApi.lookup(id,'9000000001'),null);assert.equal(call().url,'/api/v1/customers/lookup?locationId='+id+'&mobile=9000000001');assert.equal(call().init.credentials,'same-origin');});});
test('lookup projects minimal result only',async()=>{await mock({...minimal,address:'not displayed',mobile:'+919000000001'},200,async()=>assert.deepEqual(await customerApi.lookup(id,'9000000001'),minimal));});
test('directory rejects duplicate items and oversized pages',async()=>{await mock({items:[minimal,minimal],nextCursor:null},200,async()=>assert.rejects(()=>customerApi.list(id,'',null)));});
test('create confirms matching receipt and sends CSRF',async()=>{const body={name:minimal.name,mobile:'9000000001',locationId:id,requestKey:key};await mock({...receipt,customer:minimal},200,async call=>{assert.deepEqual(await customerApi.create(body,'csrf'),{...receipt,customer:minimal});assert.equal(call().init.method,'POST');assert.equal(new Headers(call().init.headers).get('X-CSRF-Token'),'csrf');assert.deepEqual(JSON.parse(call().init.body),body);});});
test('invalid receipt and mismatched customer fail closed',async()=>{await mock({...receipt,customer:{...minimal,id:key}},200,async()=>assert.rejects(()=>customerApi.create({locationId:id},'csrf')));});
test('operation recheck and error statuses are not converted into success',async()=>{await mock(receipt,200,async call=>{assert.deepEqual(await customerApi.operation(key,C.create),receipt);assert.ok(call().url.endsWith('?action=customers.create'));});for(const status of [403,409,429])await mock({error:{code:'DENIED',message:'Unavailable'}},status,async()=>assert.rejects(()=>customerApi.lookup(id,'9000000001'),e=>e.status===status));});

test('specific detail verifies identity and field authorization',async()=>{
 const edit={...minimal,version:'2',address:'Synthetic address',allowedActions:[C.edit]};
 await mock(edit,200,async call=>{assert.deepEqual(await customerApi.detail(id,id),edit);assert.equal(call().url,'/api/v1/customers/'+id+'?locationId='+id);});
 for(const v of [{...edit,mobile:'+919000000001'},{...edit,id:key},{...edit,allowedActions:[C.lookup]}])await mock(v,200,async()=>assert.rejects(()=>customerApi.detail(id,id)));
});
test('edit and correction use distinct endpoints, revision, CSRF and exact receipt',async()=>{
 const edit={locationId:id,requestKey:key,expectedVersion:'1',name:'Updated'},correction={locationId:id,requestKey:key,expectedVersion:'1',mobile:'9000000044'},r={...receipt,resultVersion:'2'};
 await mock(r,200,async call=>{assert.deepEqual(await customerApi.edit(id,edit,'csrf'),r);assert.equal(call().init.method,'PATCH');assert.deepEqual(JSON.parse(call().init.body),edit);});
 await mock(r,200,async call=>{assert.deepEqual(await customerApi.correct(id,correction,'csrf'),r);assert.ok(call().url.endsWith('/correct-mobile'));assert.equal(call().init.method,'POST');assert.deepEqual(JSON.parse(call().init.body),correction);});
 await mock({...r,resultRef:key},200,async()=>assert.rejects(()=>customerApi.edit(id,edit,'csrf')));
});

test('customer detail never returns undelivered owner history or wallet data',async()=>{
 const current={...minimal,version:'3',mobile:'+919000000001',address:null,allowedActions:[C.view]};
 await mock({...current,invoices:[{number:'SYNTHETIC'}],walletBalance:'0',serials:['SYNTHETIC']},200,async()=>assert.deepEqual(await customerApi.detail(id,id),current));
});

test('literal name prefix punctuation is transported as query data',async()=>{
 await mock({items:[minimal],nextCursor:null},200,async call=>{await customerApi.list(id,'A..B & Co',null);const url=new URL(call().url,'https://example.test');assert.equal(url.pathname,'/api/v1/customers');assert.equal(url.searchParams.get('search'),'A..B & Co');});
});

test('directory-only address and creation date are validated and retained; lookup stays minimal',async()=>{
 const createdAt='2026-12-16T03:30:00.000Z',full={...minimal,address:'Synthetic address',createdAt};
 await mock({items:[full],nextCursor:null},200,async()=>assert.deepEqual(await customerApi.list(id,'',null),{items:[full],nextCursor:null}));
 await mock({items:[{...full,address:null}],nextCursor:null},200,async()=>assert.equal((await customerApi.list(id,'',null)).items[0].address,null));
 await mock({items:[minimal],nextCursor:null},200,async()=>assert.deepEqual((await customerApi.list(id,'',null)).items[0],minimal));
 await mock(full,200,async()=>assert.deepEqual(await customerApi.lookup(id,'9000000001'),minimal));
 for(const invalid of [{...full,address:123},{...full,address:'a'.repeat(501)},{...full,createdAt:'not a date'},{...full,createdAt:'2026-02-30T00:00:00.000Z'}]){
  await mock({items:[invalid],nextCursor:null},200,async()=>assert.rejects(()=>customerApi.list(id,'',null)));
 }
});

test('directory transports selected filters and validates authoritative totals',async()=>{
 const filters={createdPeriod:'this_month',purchaseActivity:'purchased',storeCredit:'positive'};
 const summary={total:45,newThisMonth:5,purchasingCustomers:12,storeCreditCustomers:2};
 await mock({items:[minimal],nextCursor:null,summary},200,async call=>{
  assert.deepEqual(await customerApi.list(id,'Synthetic',null,filters),{items:[minimal],nextCursor:null,summary});
  const q=new URL(call().url,'https://example.test').searchParams;
  assert.equal(q.get('includeSummary'),'true');for(const [k,v] of Object.entries(filters))assert.equal(q.get(k),v);
 });
 await mock({items:[],nextCursor:null,summary:{total:0,newThisMonth:0}},200,async()=>{
  assert.deepEqual((await customerApi.list(id,'',null,filters)).summary,{total:0,newThisMonth:0});
 });
 for(const invalid of [{total:-1,newThisMonth:0},{total:1,newThisMonth:2},{total:'1',newThisMonth:0},{total:2,newThisMonth:1,storeCreditCustomers:3},{total:1,newThisMonth:0,purchasingCustomers:null}]){
  await mock({items:[],nextCursor:null,summary:invalid},200,async()=>assert.rejects(()=>customerApi.list(id,'',null,filters)));
 }
});
