import test from 'node:test';
import assert from 'node:assert/strict';
import {LocationService} from '../src/modules/locations/location-service.ts';
import {L} from '../src/modules/locations/location-policy.ts';
import {parseLocationPatch} from '../src/modules/locations/location-input.ts';
import {ApiFault} from '../src/platform/http-fault.ts';
import {changeDigest} from '../src/modules/identity/public.ts';

// Scripted query adapter: exercises real owner service, validation, scope checks and
// failure paths without running PostgreSQL. It does NOT establish SQL, locking or rollback.
const uid='15c68f16-0b4c-43cb-8f5e-000000000001';
const a='15c68f16-0b4c-43cb-8f5e-000000000002';
const b='15c68f16-0b4c-43cb-8f5e-000000000003';
const reg='15c68f16-0b4c-43cb-8f5e-000000000004';
const key='15c68f16-0b4c-43cb-8f5e-000000000005';
const env={IDENTITY_CURSOR_HMAC_KEY:'a'.repeat(64),IDENTITY_OPERATION_HMAC_KEY:'b'.repeat(64)};
const req={token:'synthetic-session',csrf:'synthetic-csrf'};
const root={user:{id:uid},role:{protected:true},actions:[...Object.values(L),'identity.users.view'],policyVersion:'1'};
const scoped={...root,role:{protected:false}};
const row={id:a,type:'BRANCH',name:'Example branch',name_key:'example branch',address:null,registration_id:reg,active:true,version:'1'};
const draft={id:reg,gstin:null,legal_name:'Synthetic legal name',registered_address:'Synthetic address',state_code:'27',active:false,version:'1'};
const fail=(status,code)=>e=>e instanceof ApiFault&&e.status===status&&e.safe.code===code;
function fixture(actor,script=[],checks=[]){
 const pending=[...script],calls=[],authorization=[];
 function terminal(table,method){const next=pending.shift();assert.ok(next,'Unexpected query execution: '+table+' '+method);assert.equal(table,next[0]);assert.equal(method,next[1]);if(next[2] instanceof Error)throw next[2];return next[2];}
 function tx(table){
  const q={};
  for(const method of ['where','whereIn','whereRaw','whereExists','whereNotExists','orWhere','select','join','orderBy','orderByRaw','limit','forUpdate','forShare'])q[method]=(...args)=>{calls.push({table,method,args});return q;};
  q.first=async()=>terminal(table,'first');
  q.pluck=async()=>terminal(table,'pluck');
  q.insert=()=>{calls.push({table,method:'insert'});throw new Error('Unexpected write: '+table);};
  q.update=()=>{calls.push({table,method:'update'});throw new Error('Unexpected write: '+table);};
  q.del=()=>{calls.push({table,method:'del'});throw new Error('Unexpected write: '+table);};
  return q;
 }
 tx.raw=()=>({syntheticExpression:true});
 tx.fn={now:()=>({syntheticTime:true})};
 const auth={async authorize(token,options,work){assert.equal(token,req.token);authorization.push(options);if(options.actions?.some(action=>!actor.actions.includes(action)))throw new ApiFault(403,{code:'ACCESS_DENIED',message:'Access denied.'});return work(tx,actor);}};
 return {service:new LocationService(auth,env,checks),calls,authorization,done(){assert.deepEqual(pending,[]);assert.ok(!calls.some(c=>['insert','update','del'].includes(c.method)),'Denial must occur before writes');}};
}
test('US-001-QA03 / US-003-QA03: view-only cannot edit or deactivate directly',async()=>{
 const f=fixture({...scoped,actions:[L.view]});
 await assert.rejects(f.service.edit(req,a,{name:'Changed',expectedVersion:'1',requestKey:key}),fail(403,'ACCESS_DENIED'));
 await assert.rejects(f.service.status(req,a,{active:false,expectedVersion:'1',requestKey:key}),fail(403,'ACCESS_DENIED'));
 f.done();
});
test('US-001-QA03 / US-002-QA05/10: out-of-scope detail and forged context use the current user grant query',async()=>{
 const f=fixture(scoped,[['locations_location as l','first',undefined],['locations_location as l','first',undefined]]);
 await assert.rejects(f.service.detail(req,b),fail(404,'NOT_FOUND'));
 await assert.rejects(f.service.context(req,{locationId:b}),fail(404,'NOT_FOUND'));
 assert.equal(f.calls.filter(c=>c.table==='locations_location as l'&&c.method==='whereIn'&&c.args[0]==='l.id').length,2);
 assert.equal(f.calls.filter(c=>c.table==='locations_user_grant'&&c.method==='where'&&c.args[0].user_id===uid).length,2);
 f.done();
});
test('US-001-QA04 / US-002-QA11: revoked grant and stale version stop a location edit before write',async()=>{
 for(const [actor,visible,status,code] of [[scoped,undefined,404,'NOT_FOUND'],[root,row,409,'STALE_RECORD']]){
  const f=fixture(actor,[['locations_operation','first',undefined],['locations_location as l','first',visible]]);
  await assert.rejects(f.service.edit(req,a,{name:'Changed',expectedVersion:'2',requestKey:key}),fail(status,code));
  assert.equal(f.authorization[0].exclusive,true);assert.equal(f.authorization[0].mutation,true);assert.equal(f.authorization[0].csrf,req.csrf);f.done();
 }
});
test('US-001-QA06: unapproved registration activation is rejected before persistence',async()=>{
 const f=fixture(root,[['locations_operation','first',undefined]]);
 await assert.rejects(f.service.saveRegistration(req,{legalName:draft.legal_name,registeredAddress:draft.registered_address,stateCode:'27',active:true,requestKey:key}),e=>e instanceof ApiFault&&e.safe.field==='active');
 f.done();
});
test('US-001-QA07: an editable registration linked to two locations requires both current grants',async()=>{
 const f=fixture(scoped,[['locations_operation','first',undefined],['locations_registration as r','first',draft],['locations_location','pluck',[a,b]],['locations_user_grant','pluck',[a]]]);
 await assert.rejects(f.service.saveRegistration(req,{legalName:'Changed',registeredAddress:draft.registered_address,stateCode:'27',active:false,expectedVersion:'1',requestKey:key},reg),fail(403,'ACCESS_DENIED'));
 assert.ok(f.calls.some(c=>c.table==='locations_user_grant'&&c.method==='whereIn'&&c.args[0]==='location_id'&&c.args[1].length===2));
 f.done();
});
test('US-002-QA12: original operation context revocation denies status and same-key replay',async()=>{
 const body={name:'Changed',expectedVersion:'1',requestKey:key};
 const op={result_kind:'LOCATION',result_ref:a,result_version:'2',context_refs:[a],payload_digest:changeDigest(Buffer.from(env.IDENTITY_OPERATION_HMAC_KEY,'hex'),L.edit,a,parseLocationPatch(body))};
 const f=fixture(scoped,[['locations_operation','first',op],['locations_user_grant','pluck',[]],['locations_operation','first',op],['locations_user_grant','pluck',[]]]);
 await assert.rejects(f.service.operation(req,key,{action:L.edit}),fail(403,'ACCESS_DENIED'));
 await assert.rejects(f.service.edit(req,a,body),fail(403,'ACCESS_DENIED'));
 f.done();
});
test('US-003-QA02: BLOCKED, UNKNOWN and thrown delivered checker all stop status write',async()=>{
 for(const [checker,status,code] of [[async()=> 'BLOCKED',409,'RESOLVE_OUTSTANDING'],[async()=> 'UNKNOWN',503,'CHECK_STATUS'],[async()=>{throw Error('fixture unavailable');},503,'CHECK_STATUS']]){
  const f=fixture(root,[['locations_operation','first',undefined],['locations_location as l','first',row],['locations_location','first',row]],[checker]);
  await assert.rejects(f.service.status(req,a,{active:false,expectedVersion:'1',requestKey:key}),fail(status,code));
  assert.ok(f.calls.some(c=>c.table==='locations_location'&&c.method==='forUpdate'));assert.equal(f.authorization[0].exclusive,true);f.done();
 }
});
test('US-003-QA04: stale status stops before checker and persistence',async()=>{
 const f=fixture(root,[['locations_operation','first',undefined],['locations_location as l','first',row],['locations_location','first',row]],[async()=>{assert.fail('stale command must not reach checker');}]);
 await assert.rejects(f.service.status(req,a,{active:false,expectedVersion:'2',requestKey:key}),fail(409,'STALE_RECORD'));f.done();
});
test('US-003-QA05: inactive location is unavailable for current context even for root',async()=>{
 const f=fixture(root,[['locations_location as l','first',{...row,active:false}]]);
 await assert.rejects(f.service.context(req,{locationId:a}),fail(403,'ACCESS_DENIED'));f.done();
});
test('US-002-QA12: revoked grant operation context denies receipt and exact grant replay',async()=>{
 const target=b,body={locationIds:[a],expectedRevision:'1',expectedManageableFingerprint:'c'.repeat(64),requestKey:key};
 const op={result_kind:'GRANTS',result_ref:target,result_version:'2',context_refs:[a,b],payload_digest:changeDigest(Buffer.from(env.IDENTITY_OPERATION_HMAC_KEY,'hex'),L.assign,target,body)};
 const f=fixture(scoped,[['locations_operation','first',op],['locations_user_grant','pluck',[a]],['locations_operation','first',op],['locations_user_grant','pluck',[a]]]);
 await assert.rejects(f.service.operation(req,key,{action:L.assign}),fail(403,'ACCESS_DENIED'));
 await assert.rejects(f.service.saveGrants(req,target,body),fail(403,'ACCESS_DENIED'));
 f.done();
});
test('US-002-QA13/14: missing review fingerprint, duplicate IDs or forged shape rejected before authorization',async()=>{
 const f=fixture(root),valid={locationIds:[a],expectedRevision:'1',expectedManageableFingerprint:'c'.repeat(64),requestKey:key};
 const {expectedManageableFingerprint:_omit,...missing}=valid;
 for(const body of [missing,{...valid,locationIds:[a,a]},{...valid,actorId:uid},{...valid,expectedManageableFingerprint:'bad'}])await assert.rejects(f.service.saveGrants(req,b,body),e=>e instanceof ApiFault&&e.status===422);
 assert.equal(f.authorization.length,0);f.done();
});
