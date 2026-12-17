import test from 'node:test';
import assert from 'node:assert/strict';
import {D,deliveryApi,bookingSummary} from '../src/modules/delivery/delivery-api.ts';
const id='10000000-0000-4000-8000-000000000001',other='10000000-0000-4000-8000-000000000002';
const summary={id,number:'DB-1',branchName:'Branch A',customerName:'Example',mobileDisplay:'+91 ••••••1234',address:'Main Road, Patna',deliveryDate:'2026-11-28',typeName:'Home delivery',state:'PENDING',version:'1',allowedActions:[D.view,D.dispatch]};
const invalid=e=>e.details?.code==='INVALID_RESPONSE';
async function fixture(body,work){const orig=globalThis.fetch;const calls=[];globalThis.fetch=async(url,init)=>{calls.push({url,init});return new Response(JSON.stringify(body),{status:200,headers:{'content-type':'application/json'}});};try{await work(calls);}finally{globalThis.fetch=orig;}}
test('dashboard counts reconcile, scheduled subset, and filters are encoded',async()=>{
 const good={total:'8',pending:'5',scheduled:'3',dispatched:'2',completed:'1'};
 await fixture(good,async calls=>{assert.deepEqual(await deliveryApi.dashboard({branchIds:id,from:'2026-11-28',to:'2026-11-30'}),good);assert.equal(new URL(calls[0].url,'https://fixture.invalid').searchParams.get('branchIds'),id);});
 for(const bad of [{...good,total:'9'},{...good,scheduled:'6'},{...good,pending:5},{...good,total:'9223372036854775808'},{...good,unexpected:'0'}])await fixture(bad,async()=>assert.rejects(deliveryApi.dashboard({}),invalid));
});
test('booking projection rejects illegal actions, invalid dates and duplicate or empty cursor pages',async()=>{
 assert.deepEqual(bookingSummary(summary),summary);
 for(const bad of [{...summary,state:'DELIVERED'},{...summary,deliveryDate:'2026-02-30'},{...summary,mobileDisplay:'+919801001234'},{...summary,address:' '},{...summary,allowedActions:[D.view,'sales.pos.complete']},{...summary,allowedActions:[D.view,D.view]}])assert.throws(()=>bookingSummary(bad),invalid);
 for(const bad of [{items:[summary,summary],nextCursor:null},{items:[],nextCursor:'cursor'},{items:[summary],nextCursor:'bad cursor'}])await fixture(bad,async()=>assert.rejects(deliveryApi.list({}),invalid));
});
test('selectors cannot expose inactive choices for writes',async()=>{
 await fixture({items:[{id,name:'Inactive',active:false,version:'1',allowedActions:[D.typeView]}],nextCursor:null},async()=>assert.rejects(deliveryApi.types({active:true}),invalid));
 await fixture({items:[{id,name:'Branch',active:false}],nextCursor:null},async()=>assert.rejects(deliveryApi.branches(D.create,'',null),invalid));
 await fixture({items:[{id,name:'Branch',active:false}],nextCursor:null},async()=>assert.equal((await deliveryApi.branches(D.view,'',null)).items[0].active,false));
});
test('operation receipt must identify requested booking; history must follow legal ordered states',async()=>{
 await fixture({state:'CONFIRMED',resultRef:other,resultVersion:'2'},async()=>assert.rejects(deliveryApi.transition(id,'dispatch',{expectedVersion:'1',requestKey:other},'fixture'),invalid));
 const h={at:'2026-11-28T00:00:00Z',actorDisplay:'Example',fromState:null,toState:'PENDING'};
 await fixture({items:[h,{...h,fromState:'PENDING',toState:'DELIVERED'}]},async()=>assert.rejects(deliveryApi.history(id),invalid));
 await fixture({items:[h,{...h,fromState:'PENDING',toState:'DISPATCHED'},{...h,fromState:'DISPATCHED',toState:'DELIVERED'}]},async()=>assert.equal((await deliveryApi.history(id)).length,3));
});

test('delivery type status filters remain server-side and reject mismatched inactive results',async()=>{
 const row={id,name:'Inactive',active:false,version:'1',allowedActions:[D.typeView]};
 await fixture({items:[row],nextCursor:null},async calls=>{assert.equal((await deliveryApi.types({active:false,search:'In',limit:25})).items[0].active,false);const params=new URL(calls[0].url,'https://fixture.invalid').searchParams;assert.equal(params.get('active'),'false');assert.equal(params.get('search'),'In');});
 await fixture({items:[{...row,active:true}],nextCursor:null},async()=>assert.rejects(deliveryApi.types({active:false}),invalid));
 await fixture({items:[{id,name:'Hidden status'}],nextCursor:null},async()=>assert.rejects(deliveryApi.types({active:false}),invalid));
});

import {workspaceMenuNavigation,groupWorkspaceNavigation,workspaceMenuActivePath,locationReturnPath} from '../src/modules/identity/workspace-navigation.ts';
const deliveryView='delivery.bookings.view',deliveryType='delivery.types.view',deliveryCreate='delivery.bookings.create',deliveryDashboard='delivery.dashboard.view';
const deliveryNav=action=>[{path:'/delivery',label:'Delivery',allowedActions:[action]}];
const deliveryPaths=(n,a)=>workspaceMenuNavigation(n,a).map(x=>x.path);
test('delivery booking-only navigation does not reveal types',()=>assert.deepEqual(deliveryPaths(deliveryNav(deliveryView),[deliveryView]),['/delivery']));
test('delivery type-only navigation has one authorized menu',()=>assert.deepEqual(deliveryPaths(deliveryNav(deliveryType),[deliveryType]),['/delivery/types']));
test('both permitted delivery screens appear in the same group',()=>assert.deepEqual(groupWorkspaceNavigation(workspaceMenuNavigation(deliveryNav(deliveryView),[deliveryView,deliveryType]),[deliveryView,deliveryType]).map(x=>[x.label,x.items.map(y=>y.path)]),[['Delivery & service',['/delivery','/delivery/types']]]));
test('missing delivery parent or parent grant does not expose a submenu',()=>{assert.deepEqual(deliveryPaths([], [deliveryType]),[]);assert.deepEqual(deliveryPaths(deliveryNav(deliveryView),[deliveryType]),[]);});
test('delivery create-only and dashboard-only retain booking menu',()=>{for(const a of [deliveryCreate,deliveryDashboard])assert.deepEqual(deliveryPaths(deliveryNav(a),[a]),['/delivery']);});
test('active path distinguishes delivery types and booking action routes',()=>{assert.equal(workspaceMenuActivePath('/delivery/types',[deliveryView,deliveryType]),'/delivery/types');assert.equal(workspaceMenuActivePath('/delivery/123/dispatch',[deliveryView,deliveryType]),'/delivery');assert.equal(workspaceMenuActivePath('/delivery',[deliveryType]),'/delivery/types');});
test('delivery scope switch discards booking action route and retains permitted type list',()=>{assert.equal(locationReturnPath('/delivery/123/dispatch',deliveryNav(deliveryView),[deliveryView,deliveryType]),'/delivery');assert.equal(locationReturnPath('/delivery/types',deliveryNav(deliveryView),[deliveryView,deliveryType]),'/delivery/types');assert.equal(locationReturnPath('/delivery/types',deliveryNav(deliveryView),[]),'/home');});


test('delivery pages preserve scoped cursor filters and all-authorized selection omits branch ID',async()=>{
 const nextCursor='fixture_cursor';
 await fixture({items:[summary],nextCursor},async calls=>{const page=await deliveryApi.list({branchIds:id,state:'PENDING',limit:25});assert.equal(page.nextCursor,nextCursor);const query=new URL(calls[0].url,'https://fixture.invalid').searchParams;assert.equal(query.get('branchIds'),id);assert.equal(query.get('limit'),'25');assert.equal(query.get('state'),'PENDING');});
 await fixture({items:[],nextCursor:null},async calls=>{const page=await deliveryApi.list({branchIds:id,state:'PENDING',cursor:nextCursor,limit:25});assert.equal(page.items.length,0);const query=new URL(calls[0].url,'https://fixture.invalid').searchParams;assert.equal(query.get('cursor'),nextCursor);assert.equal(query.get('branchIds'),id);assert.equal(query.get('state'),'PENDING');});
 await fixture({items:[summary],nextCursor:null},async calls=>{await deliveryApi.list({branchIds:undefined,limit:25});const query=new URL(calls[0].url,'https://fixture.invalid').searchParams;assert.equal(query.has('branchIds'),false);assert.equal(query.has('cursor'),false);});
 await fixture({total:'1',pending:'1',scheduled:'0',dispatched:'0',completed:'0'},async calls=>{await deliveryApi.dashboard({branchIds:undefined});assert.equal(new URL(calls[0].url,'https://fixture.invalid').searchParams.has('branchIds'),false);});
});
