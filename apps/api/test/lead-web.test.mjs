import test from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
const webPath=new URL('../../web/src/modules/leads/lead-api.ts',import.meta.url).href;
const boundary=String.raw`const fail=()=>Object.assign(new Error('Invalid response'),{code:'BAD_RESPONSE'});
export const bad=()=>{throw fail()};export function record(v){if(!v||typeof v!=='object'||Array.isArray(v))return bad();return v;}export function string(v){if(typeof v!=='string')return bad();return v;}export function boolean(v){if(typeof v!=='boolean')return bad();return v;}export function array(v,p){if(!Array.isArray(v))return bad();return v.map(p);}
export const params=q=>'?'+new URLSearchParams(Object.entries(q).filter(([,v])=>v!==undefined)),segment=encodeURIComponent;
export let response,calls=[];export function reset(v){response=v;calls=[];}export async function read(path){calls.push({path});return response;}export async function write(path,method,body,csrf){calls.push({path,method,body,csrf});return response;}
`;
const url='data:text/javascript,'+encodeURIComponent(boundary);const hook=registerHooks({resolve(s,c,n){if(c.parentURL===webPath&&s==='../identity/admin-api.ts')return {url,shortCircuit:true};return n(s,c);}});
const web=await import(webPath),adapter=await import(url);hook.deregister();
const ref=n=>'10000000-0000-4000-8000-'+String(n).padStart(12,'0');const [lead,branch,other,customer,key,employee]=Array.from({length:6},(_,i)=>ref(i+1));
const viewer=['leads.view','leads.history'],editor=[...viewer,'leads.edit','leads.status','leads.assign','leads.followup','customers.lookup'];
const row={id:lead,branchId:branch,branchName:'Branch A',name:'Synthetic contact',mobileDisplay:'+91 ••••••1234',interestLabel:'Phone',inquiryDate:'2026-11-30',expectedTimeline:'Next week',status:'LOST',version:'4',allowedActions:viewer};
const detail={...row,mobile:'+919000001234',alternateMobile:null,notes:null,interestText:'Phone'};
test('directory rejects foreign branch, duplicate or unauthorized action and historical active appointment',()=>{assert.equal(web.parseLeadPage({items:[row],nextCursor:null},viewer,branch).items[0].status,'LOST');for(const item of [{...row,branchId:other},{...row,allowedActions:[...viewer,'leads.edit']},{...row,followupAt:'2026-12-01T04:00:00Z'}])assert.throws(()=>web.parseLeadPage({items:[item],nextCursor:null},viewer,branch),{code:'BAD_RESPONSE'});assert.throws(()=>web.parseLeadPage({items:[row,row],nextCursor:null},viewer),{code:'BAD_RESPONSE'});});
test('detail validates hidden customer reference, product identity, inactive historical assignment and exact record',()=>{assert.equal(web.parseLeadDetail(detail,lead,viewer).interestText,'Phone');assert.throws(()=>web.parseLeadDetail({...detail,customerId:customer},lead,viewer),{code:'BAD_RESPONSE'});assert.throws(()=>web.parseLeadDetail({...detail,interestSkuId:other},lead,editor),{code:'BAD_RESPONSE'});assert.throws(()=>web.parseLeadDetail(detail,other,editor),{code:'BAD_RESPONSE'});assert.equal(web.parseLeadDetail({...detail,assignedName:'Former employee',assigneeActive:false},lead,viewer).assigneeActive,false);assert.throws(()=>web.parseLeadDetail({...detail,assignedName:'Former employee'},lead,viewer),{code:'BAD_RESPONSE'});});
test('edit and status-check use exact original lead and next version; malformed receipts rejected',async()=>{const payload={name:'Updated',mobile:'+919000001234',interestText:'Phone',inquiryDate:'2026-11-30',expectedTimeline:'Next week',expectedVersion:'4',requestKey:key};const good={state:'CONFIRMED',resultRef:lead,resultVersion:'5'};adapter.reset(good);assert.deepEqual(await web.leadApi.edit(lead,payload,'csrf'),good);assert.deepEqual(adapter.calls,[{path:'/leads/'+lead,method:'PATCH',body:payload,csrf:'csrf'}]);adapter.reset(good);assert.deepEqual(await web.leadApi.recover(lead,key,'leads.edit','4'),good);assert.equal(adapter.calls[0].path,'/leads/operations/'+key+'?action=leads.edit');for(const bad of [{...good,resultRef:other},{...good,resultVersion:'6'}]){adapter.reset(bad);await assert.rejects(()=>web.leadApi.recover(lead,key,'leads.edit','4'),{code:'BAD_RESPONSE'});}});
test('history retains prior appointment when status Lost, rejects invalid order and missing schedule',()=>{const old={status:'FOLLOW_UP_SCHEDULED',assignedEmployeeId:employee,assignedName:'Employee',followupAt:'2026-12-01T04:00:00Z'},after={...old,status:'LOST'},item={action:'STATUS',at:'2026-11-30T12:00:00Z',version:'4',priorState:old,newState:after};assert.deepEqual(web.parseLeadHistory({items:[item],nextCursor:null}).items[0].newState,after);assert.throws(()=>web.parseLeadHistory({items:[item,item],nextCursor:null}),{code:'BAD_RESPONSE'});assert.throws(()=>web.parseLeadHistory({items:[{...item,newState:{...old,followupAt:null}}],nextCursor:null}),{code:'BAD_RESPONSE'});});

test('status choices exclude scheduling without the separate follow-up permission',()=>{assert.deepEqual(web.leadStatusChoices(false),['NEW','IN_PROGRESS','CONVERTED','LOST']);assert.deepEqual(web.leadStatusChoices(true),['NEW','IN_PROGRESS','FOLLOW_UP_SCHEDULED','CONVERTED','LOST']);});

test('directory totals and appointment buckets are validated and transported without changing legacy responses',async()=>{
 const summary={total:9,open:5,overdue:1,today:2,upcoming:1,converted:3,lost:1};
 assert.deepEqual(web.parseLeadPage({items:[row],nextCursor:null,summary},viewer,branch).summary,summary);
 assert.equal(web.parseLeadPage({items:[row],nextCursor:null},viewer,branch).summary,undefined);
 for(const invalid of [{...summary,total:10},{...summary,overdue:-1},{...summary,today:6},{...summary,converted:'3'}])assert.throws(()=>web.parseLeadPage({items:[],nextCursor:null,summary:invalid},viewer),{code:'BAD_RESPONSE'});
 adapter.reset({items:[],nextCursor:null,summary});
 await web.leadApi.list({branchIds:branch,includeSummary:'true',bucket:'overdue',sort:'followup'},viewer);
 const q=new URL(adapter.calls[0].path,'https://example.test').searchParams;
 assert.equal(q.get('branchIds'),branch);assert.equal(q.get('bucket'),'overdue');assert.equal(q.get('sort'),'followup');assert.equal(q.get('includeSummary'),'true');
});

// Single-page contact selection: existing scoped reads and exact lookup only.
const contactOptions=await import('../../web/src/modules/leads/lead-contact-options.ts');
test('contact dropdown groups bounded lead results and exact customer match with distinct keys',async()=>{
 const calls=[],c={id:lead,name:'Synthetic customer',mobileDisplay:'+91 ••••••1234'};
 const r=await contactOptions.loadLeadContactOptions({search:'9000001234',exactMobile:'+919000001234',cursor:null,readLeads:async(q,cursor)=>{calls.push(['lead',q,cursor]);return {items:[row],nextCursor:'next'};},lookupCustomer:async(m)=>{calls.push(['customer',m]);return c;}});
 assert.deepEqual(r.items.map(x=>[x.id,x.kind]),[['lead:'+lead,'lead'],['customer:'+lead,'customer']]);assert.equal(r.items[1].mobile,'+919000001234');assert.equal(r.nextCursor,'next');assert.deepEqual(calls,[['lead','9000001234',null],['customer','+919000001234']]);
});
test('contact dropdown does not query a customer for name, partial mobile, cursor continuation or absent lookup permission',async()=>{
 const never=async()=>{throw Error('unexpected customer lookup')};const readLeads=async()=>({items:[row],nextCursor:null});
 for(const search of ['Synthetic','9000'])assert.equal((await contactOptions.loadLeadContactOptions({search,cursor:null,readLeads,lookupCustomer:never})).items.length,1);
 assert.equal((await contactOptions.loadLeadContactOptions({search:'9000001234',exactMobile:'+919000001234',cursor:'next',readLeads,lookupCustomer:never})).items.length,1);
 assert.equal((await contactOptions.loadLeadContactOptions({search:'9000001234',exactMobile:'+919000001234',cursor:null,readLeads})).items.length,1);
 await assert.rejects(()=>contactOptions.loadLeadContactOptions({search:'9000001234',exactMobile:'+919000001234',cursor:null,lookupCustomer:async()=>({id:customer,name:'Mismatch',mobileDisplay:'+91 ••••••9999'})}));
});

test('contact options reject inconsistent exact-mobile inputs before any read',async()=>{
 const never=async()=>{throw Error('unexpected network request')};
 for(const [search,exactMobile] of [['Amit','+919000001234'],['9000','+919000001234'],['9000001234','+919000009999'],['9000001234','1234']])await assert.rejects(()=>contactOptions.loadLeadContactOptions({search,exactMobile,cursor:null,readLeads:never,lookupCustomer:never}),/complete mobile number/);
});
test('contact dropdown includes deduplicated directory customers when authorized',async()=>{
 const c={id:customer,name:'Saifuzzma',mobileDisplay:'+91 ••••••7999'};
 const r=await contactOptions.loadLeadContactOptions({search:'9000007999',exactMobile:'+919000007999',cursor:null,readCustomers:async()=>({items:[c,{id:branch,name:'Another',mobileDisplay:'+91 ••••••8888'}],nextCursor:null}),lookupCustomer:async()=>c});
 assert.equal(r.items.length,2);assert.equal(r.items[0]?.mobile,'+919000007999');assert.equal(r.items[1]?.mobile,undefined);
});
