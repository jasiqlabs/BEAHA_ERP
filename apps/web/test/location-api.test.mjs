import test from 'node:test';
import assert from 'node:assert/strict';
import {locationApi,L,scopeUnavailable,assignmentNeedsRefresh,contextMatchesPolicy,canManageAssociations} from '../src/modules/locations/location-api.ts';
const id='15c68f16-0b4c-43cb-8f5e-000000000001',key='15c68f16-0b4c-43cb-8f5e-000000000002',csrf='synthetic-csrf';
const branch={id,type:'BRANCH',name:'Example branch',address:null,active:true,version:'1',allowedActions:[L.view]};
const reg={id,gstin:null,legalName:'Example legal name',registeredAddress:'Example address',stateCode:'27',active:false,version:'1',allowedActions:[L.registrationView]};
const option={id,type:'BRANCH',name:branch.name,active:true};
const page=items=>({items,nextCursor:null});
async function fixture(path,method,response,run,body,status=200){
 const original=globalThis.fetch;let calls=0;
 globalThis.fetch=async(url,init)=>{calls++;assert.equal(url,'/api/v1'+path);assert.equal(init.method??'GET',method);assert.equal(init.credentials,'same-origin');assert.equal(init.cache,'no-store');assert.equal(init.redirect,'error');if(body){assert.equal(init.headers.get('X-CSRF-Token'),csrf);assert.deepEqual(JSON.parse(init.body),body);}return new Response(JSON.stringify(response),{status,headers:{'Content-Type':'application/json'}});};
 try{return await run();}finally{globalThis.fetch=original;assert.equal(calls,1);}
}
test('directory filtering and no unauthorized registration field',async()=>{const result=await fixture('/locations?type=BRANCH&search=A%26B&limit=25','GET',page([branch]),()=>locationApi.list({type:'BRANCH',search:'A&B',limit:25}));assert.deepEqual(result,page([branch]));assert.equal(Object.hasOwn(result.items[0],'registrationId'),false);});
test('location create and edit preserve request key and expected revision',async()=>{const body={type:'BRANCH',name:'Example branch',requestKey:key};assert.deepEqual(await fixture('/locations','POST',branch,()=>locationApi.create(body,csrf),body,201),branch);const patch={name:'Renamed',requestKey:key,expectedVersion:'1'};assert.deepEqual(await fixture('/locations/'+id,'PATCH',{...branch,name:'Renamed'},()=>locationApi.edit(id,patch,csrf),patch),{...branch,name:'Renamed'});});
test('registration directory and detail preserve inactive and absent GSTIN',async()=>{assert.deepEqual(await fixture('/locations/registrations','GET',page([reg]),()=>locationApi.registrations({})),page([reg]));assert.deepEqual(await fixture('/locations/registrations/'+id,'GET',reg,()=>locationApi.registration(id)),reg);});
test('registration draft create, edit and explicit unlink use correct verbs',async()=>{const body={gstin:null,legalName:reg.legalName,registeredAddress:reg.registeredAddress,stateCode:'27',active:false,requestKey:key};assert.deepEqual(await fixture('/locations/registrations','POST',reg,()=>locationApi.createRegistration(body,csrf),body,201),reg);const patch={...body,expectedVersion:'1'};await fixture('/locations/registrations/'+id,'PATCH',reg,()=>locationApi.editRegistration(id,patch,csrf),patch);const link={registrationId:null,expectedVersion:'1',requestKey:key};await fixture('/locations/'+id+'/registration','PUT',branch,()=>locationApi.link(id,link,csrf),link);});
test('assignment review and save carry server fingerprint and explicit subset',async()=>{const review={userId:id,userName:'Synthetic staff',revision:'2',manageableFingerprint:'a'.repeat(64),branches:[{...option,assigned:true}],warehouses:[]};assert.deepEqual(await fixture('/users/'+id+'/locations','GET',review,()=>locationApi.grants(id)),review);const body={locationIds:[],expectedRevision:'2',expectedManageableFingerprint:review.manageableFingerprint,requestKey:key};await fixture('/users/'+id+'/locations','PUT',{userId:id,revision:'3'},()=>locationApi.saveGrants(id,body,csrf),body);});
test('working context confirms server selection; status and history use owner routes',async()=>{const context={branches:[option],warehouses:[],policyVersion:'2',scopeRevision:'1',activeSelection:id,fixed:true};assert.deepEqual(await fixture('/context/options?locationId='+id,'GET',context,()=>locationApi.context(id)),context);const body={active:false,expectedVersion:'1',requestKey:key};await fixture('/locations/'+id+'/status','POST',{...branch,active:false},()=>locationApi.status(id,body,csrf),body);const history=page([{at:'2026-11-27T00:00:00Z',actorDisplay:'Synthetic operator',actionLabel:'Location status changed',summary:'Deactivated'}]);assert.deepEqual(await fixture('/locations/'+id+'/history','GET',history,()=>locationApi.history(id,null)),history);});
test('stale, forbidden, expired and unavailable errors remain distinct',async()=>{for(const [status,code] of [[409,'STALE_RECORD'],[403,'ACCESS_DENIED'],[401,'UNAUTHENTICATED'],[503,'CHECK_STATUS']]){await assert.rejects(fixture('/locations/'+id,'GET',{error:{code,message:'Refresh the record.'}},()=>locationApi.detail(id),undefined,status),e=>e.status===status&&e.details.code===code);}});
test('malformed records and unconfirmed operation responses never become success',async()=>{await assert.rejects(fixture('/locations/'+id,'GET',{...branch,type:'STORE'},()=>locationApi.detail(id)),e=>e.details.code==='INVALID_RESPONSE');await assert.rejects(fixture('/locations/operations/'+key+'?action='+L.edit,'GET',{state:'PENDING'},()=>locationApi.operation(key,L.edit)),e=>e.details.code==='INVALID_RESPONSE');const confirmed={state:'CONFIRMED',resultRef:id,resultVersion:'2'};assert.deepEqual(await fixture('/locations/operations/'+key+'?action='+L.edit,'GET',confirmed,()=>locationApi.operation(key,L.edit)),confirmed);});

// BE-02 US-002-QA01/02/05/06/10: malformed or stale context must not render unauthorized choices.
test('context rejects inactive, wrong-type, duplicate or mismatched selected locations',async()=>{
 const context={branches:[option],warehouses:[],policyVersion:'2',scopeRevision:'1',activeSelection:id,fixed:true};
 for(const malformed of [{...context,branches:[{...option,active:false}]},{...context,branches:[],warehouses:[option]},{...context,branches:[option,option],fixed:false},{...context,activeSelection:key},{...context,fixed:false}])await assert.rejects(fixture('/context/options','GET',malformed,()=>locationApi.context()),e=>e.details.code==='INVALID_RESPONSE');
 await assert.rejects(fixture('/context/options?locationId='+key,'GET',context,()=>locationApi.context(key)),e=>e.details.code==='INVALID_RESPONSE');
});
// BE-02 US-002-QA08/13/14: only server-projected manageable options, no newly selectable inactive option.
test('assignment parser rejects duplicate groups and inactive unassigned options',async()=>{
 const review={userId:id,userName:'Synthetic staff',revision:'2',manageableFingerprint:'a'.repeat(64),branches:[{...option,assigned:true}],warehouses:[]};
 for(const malformed of [{...review,warehouses:[{...option,type:'WAREHOUSE',assigned:true}]},{...review,branches:[{...option,active:false,assigned:false}]}])await assert.rejects(fixture('/users/'+id+'/locations','GET',malformed,()=>locationApi.grants(id)),e=>e.details.code==='INVALID_RESPONSE');
});
// BE-02 US-001-QA03, US-002-QA11/12, US-003-QA03: remove stale scope-bound views but preserve correctable validation/conflict.
test('scope-loss UI disposition distinguishes unavailable access from correctable errors',()=>{
 for(const code of ['ACCESS_DENIED','NOT_FOUND','GRANT_EXCEEDS_ACCESS','ROLE_INACTIVE'])assert.equal(scopeUnavailable({code}),true);
 for(const code of ['STALE_RECORD','NAME_IN_USE','CSRF_DENIED','CHECK_STATUS','INVALID_FIELD'])assert.equal(scopeUnavailable({code}),false);
 assert.equal(scopeUnavailable(null),false);
});

test('US-002-QA13: stale assignment review requires refresh; no fresh submit from old fingerprint',async()=>{
 const body={locationIds:[id],expectedRevision:'2',expectedManageableFingerprint:'a'.repeat(64),requestKey:key};
 await assert.rejects(fixture('/users/'+id+'/locations','PUT',{error:{code:'STALE_RECORD',message:'Refresh and review.'}},()=>locationApi.saveGrants(id,body,csrf),body,409),e=>assignmentNeedsRefresh(e.details));
 assert.equal(assignmentNeedsRefresh(null),false);assert.equal(assignmentNeedsRefresh({code:'INVALID_FIELD'}),false);
});
test('US-002-QA01/05/11: options from a different policy are not current, even with valid shape',async()=>{
 const v={branches:[option],warehouses:[],policyVersion:'3',scopeRevision:'1',activeSelection:id,fixed:true};
 const result=await fixture('/context/options','GET',v,()=>locationApi.context());
 assert.equal(contextMatchesPolicy(result,'2'),false);assert.equal(contextMatchesPolicy(result,'3'),true);
});

const other='15c68f16-0b4c-43cb-8f5e-000000000003';
const related={id:other,type:'WAREHOUSE',name:'Example warehouse',active:false,version:'2'};
test('BW01 related list preserves inactive linked locations and rejects wrong type, repeated ids and invalid versions',async()=>{const path='/locations/'+id+'/associations';assert.deepEqual(await fixture(path,'GET',page([related]),()=>locationApi.associations(id,'BRANCH',null)),page([related]));for(const bad of [[{...related,type:'BRANCH'}],[related,related],[{...related,version:'0'}]])await assert.rejects(fixture(path,'GET',page(bad),()=>locationApi.associations(id,'BRANCH',null)),e=>e.details.code==='INVALID_RESPONSE');});
test('BW01 association mutation carries both versions, explicit linked state, and same request key',async()=>{const body={linked:false,expectedVersion:'1',otherExpectedVersion:'2',requestKey:key};const path='/locations/'+id+'/associations/'+other;await fixture(path,'PUT',{...branch,version:'2'},()=>locationApi.setAssociation(id,other,body,csrf),body);await assert.rejects(fixture(path,'PUT',{...branch,id:other},()=>locationApi.setAssociation(id,other,body,csrf),body),e=>e.details.code==='INVALID_RESPONSE');await assert.rejects(fixture(path,'PUT',{error:{code:'STALE_RECORD',message:'Review latest versions.'}},()=>locationApi.setAssociation(id,other,body,csrf),body,409),e=>assignmentNeedsRefresh(e.details));});
test('BW01 manage requires all three current actions and row actions',()=>{const actions=[L.view,L.edit,L.associationManage],row={allowedActions:actions};assert.equal(canManageAssociations(row,actions),true);for(const a of actions){assert.equal(canManageAssociations(row,actions.filter(x=>x!==a)),false);assert.equal(canManageAssociations({allowedActions:actions.filter(x=>x!==a)},actions),false);}});
