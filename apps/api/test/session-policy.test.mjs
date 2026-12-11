import test from 'node:test';
import assert from 'node:assert/strict';
import { sessionValid, shouldTouchSession, activeMeRequest, browserCookie, sessionCookie, sessionDeadlineMs, SESSION_MAX_SECONDS, SESSION_IDLE_SECONDS } from '../src/modules/identity/session-policy.ts';
const now=new Date('2026-11-27T00:00:00Z');
const actor={user:{security_version:'2',active:true},role:{id:'role',auth_epoch:'3',active:true}};
const session={user_security_version:'2',role_id:'role',role_auth_epoch:'3',issued_at:new Date(now.getTime()-3600000),expires_at:new Date(now.getTime()+39600000),last_seen_at:new Date(now.getTime()-60000),revoked_at:null};
test('current session valid; explicit activity can touch only at coalescing boundary',()=>{
  assert.equal(sessionValid(session,actor,now),true);
  assert.equal(shouldTouchSession(session,actor,now,false),false);
  assert.equal(shouldTouchSession(session,actor,now,true),true);
  assert.equal(shouldTouchSession({...session,last_seen_at:new Date(now.getTime()-59999)},actor,now,true),false);
});
test('exact absolute and idle boundaries fail closed',()=>{
  for(const row of [{...session,expires_at:now},{...session,last_seen_at:new Date(now.getTime()-7200000)},{...session,revoked_at:now}]){
    assert.equal(sessionValid(row,actor,now),false);
    assert.equal(shouldTouchSession(row,actor,now,true),false);
  }
});
test('role epoch, role identity, security version and active state must match',()=>{
  for(const current of [{...actor,user:{...actor.user,active:false}},{...actor,role:{...actor.role,active:false}},{...actor,user:{...actor.user,security_version:'3'}},{...actor,role:{...actor.role,auth_epoch:'4'}},{...actor,role:{...actor.role,id:'other'}}])assert.equal(sessionValid(session,current,now),false);
});
test('passive and cross-site requests do not extend idle',()=>{
  assert.equal(activeMeRequest({}),false);
  assert.equal(activeMeRequest({'x-beaha-activity':'interactive','sec-fetch-site':'cross-site'}),false);
  assert.equal(activeMeRequest({'x-beaha-activity':'interactive','sec-fetch-site':'same-origin'}),true);
  assert.equal(activeMeRequest({'x-beaha-activity':['interactive'],'sec-fetch-site':'same-origin'}),false);
});
test('cookie is exact, rejects duplicates, no Domain or plaintext storage',()=>{
  const token='a'.repeat(43);
  assert.equal(browserCookie({cookie:'x=y; __Host-beaha_session='+token}),token);
  assert.equal(browserCookie({cookie:'__Host-beaha_session='+token+'; __Host-beaha_session='+token}),undefined);
  assert.equal(browserCookie({cookie:'__Host-beaha_session=bad'}),undefined);
  assert.equal(sessionCookie(token,43200),'__Host-beaha_session='+token+'; Path=/; Max-Age=43200; HttpOnly; Secure; SameSite=Lax');
  assert.equal(sessionCookie('',0),'__Host-beaha_session=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax');
  assert.throws(()=>sessionCookie('bad',43200));
});

import {PolicyStreams} from '../src/modules/identity/policy-streams.ts';
import {EventEmitter} from 'node:events';
function streamResponse(){const r=Object.assign(new EventEmitter(),{chunks:[],headers:{},destroyed:false,writableEnded:false,setHeader(k,v){this.headers[k]=v;},flushHeaders(){},write(v){this.chunks.push(v);return true;},end(){this.writableEnded=true;this.emit('close');},destroy(){this.destroyed=true;this.emit('close');}});return r;}
test('policy stream caps connections, does not expose identifiers, and closes revoked sessions',()=>{const h=new PolicyStreams(2,1),a=streamResponse(),b=streamResponse(),c=streamResponse();try{const x={session:'digest-a',actor:'actor-a',ttlMs:60000,epoch:h.epoch};assert.equal(h.attach(a,x),'attached');assert.equal(h.attach(c,x),'full');assert.equal(h.attach(b,{...x,session:'digest-b',actor:'actor-b'}),'attached');h.revokeSession('digest-a');assert.equal(a.writableEnded,true);assert.equal(b.writableEnded,false);assert.equal(h.size,1);assert.equal(a.chunks.join('').includes('digest-a'),false);h.invalidatePolicy();assert.equal(b.writableEnded,true);assert.equal(h.size,0);assert.equal(h.attach(c,x),'closed');assert.match(c.chunks.join(''),/recheck/);}finally{h.shutdown();}});
test('policy streams release capacity on client disconnect and shutdown',()=>{const h=new PolicyStreams(1,1),a=streamResponse(),b=streamResponse();const x={session:'digest',actor:'actor',ttlMs:60000,epoch:h.epoch};try{assert.equal(h.attach(a,x),'attached');a.emit('close');assert.equal(h.size,0);assert.equal(h.attach(b,x),'attached');h.shutdown();assert.equal(b.writableEnded,true);assert.equal(h.size,0);}finally{h.shutdown();}});

import {beginWorkspaceChanges,finishWorkspaceChanges,noteWorkspaceChange,canReceiveWorkspaceChange} from '../src/platform/workspace-changes.ts';
test('committed hints are transaction-local and scope filtered',()=>{const tx={},other={},m=beginWorkspaceChanges(tx);noteWorkspaceChange(other,'branch-a','stock');noteWorkspaceChange(tx,null,'stock');assert.equal(m.size,0);noteWorkspaceChange(tx,'branch-a','stock','sale');noteWorkspaceChange(tx,'branch-a','stock');assert.equal(m.size,2);finishWorkspaceChanges(tx);noteWorkspaceChange(tx,'branch-b','stock');assert.equal(m.size,2);const a={actions:['inventory.stock.view'],scope:{all:false,locations:new Set(['branch-a'])}};assert.equal(canReceiveWorkspaceChange(a,{topic:'stock',location:'branch-a'}),true);assert.equal(canReceiveWorkspaceChange(a,{topic:'stock',location:'branch-b'}),false);assert.equal(canReceiveWorkspaceChange(a,{topic:'wallet',location:'branch-a'}),false);assert.equal(canReceiveWorkspaceChange(a,{topic:'stock',location:null}),false);});
test('stream filters other branches and missing read permissions',()=>{const h=new PolicyStreams(4,2),a=streamResponse(),b=streamResponse(),c=streamResponse();const x={session:'session-a',actor:'actor-a',ttlMs:60000,epoch:h.epoch};try{h.attach(a,{...x,audience:{actions:['inventory.stock.view'],scope:{all:false,locations:new Set(['branch-a'])}}});h.attach(b,{...x,session:'session-b',actor:'actor-b',audience:{actions:['inventory.stock.view'],scope:{all:false,locations:new Set(['branch-b'])}}});h.attach(c,{...x,session:'session-c',actor:'actor-c',audience:{actions:['wallet.balance_view'],scope:{all:false,locations:new Set(['branch-a'])}}});h.publish([{topic:'stock',location:'branch-a'}]);assert.match(a.chunks.join(''),/event: read\b/);assert.doesNotMatch(b.chunks.join(''),/event: read\b/);assert.doesNotMatch(c.chunks.join(''),/event: read\b/);assert.doesNotMatch(a.chunks.join(''),/branch-a|session-a/);}finally{h.shutdown();}});

test('shared directory and configuration hints require the corresponding current audience',()=>{const scope={all:false,locations:new Set(['warehouse','branch']),activeLocations:new Set(['warehouse','branch']),activeBranches:new Set(['branch'])};const yes=(actions,topic,location=null)=>canReceiveWorkspaceChange({actions,scope},{topic,location});assert.equal(yes(['products.catalog.view','locations.context'],'stock','warehouse'),false);assert.equal(yes(['products.catalog.view','locations.context'],'stock','branch'),true);assert.equal(yes(['customers.view'],'customer'),false);assert.equal(yes(['customers.view','locations.context'],'customer'),true);assert.equal(yes(['products.pricing.view','products.master.view'],'pricing'),true);assert.equal(yes(['products.catalog.view','locations.context'],'cost'),false);assert.equal(yes(['products.cost.view','products.master.view'],'cost'),true);assert.equal(yes(['wallet.balance_view'],'wallet','branch'),false);assert.equal(yes(['wallet.balance_view','customers.lookup','locations.context'],'wallet','branch'),true);assert.equal(yes(['finance.providers.view'],'financeProvider'),true);assert.equal(yes(['finance.do.lookup'],'financeProvider'),false);});

import {noteWorkspaceEmployeeChange} from '../src/platform/workspace-changes.ts';
test('self-service attendance and payslip hints are bound to the exact current employee profile',()=>{const tx={},m=beginWorkspaceChanges(tx);noteWorkspaceEmployeeChange(tx,'emp-a','ownPayslip');const c=[...m.values()][0],a={actions:['employees.portal.access','attendance.own.payslips'],scope:{all:false,locations:new Set(['branch']),employeeId:'emp-a'}};assert.equal(canReceiveWorkspaceChange(a,c),true);assert.equal(canReceiveWorkspaceChange({...a,scope:{...a.scope,employeeId:'emp-b'}},c),false);assert.equal(canReceiveWorkspaceChange({...a,actions:['attendance.own.payslips']},c),false);assert.equal(canReceiveWorkspaceChange({...a,scope:{all:true,locations:new Set()}},c),false);finishWorkspaceChanges(tx);});


test('US-003-QA03: new session allows real activity until two hours idle or twelve hours absolute',()=>{
  assert.equal(SESSION_MAX_SECONDS,43200);
  assert.equal(SESSION_IDLE_SECONDS,7200);
  const issued=new Date(now.getTime()-3*3600000),fresh={...session,issued_at:issued,expires_at:new Date(issued.getTime()+43200000),last_seen_at:new Date(now.getTime()-7199999)};
  assert.equal(sessionValid(fresh,actor,now),true);
  assert.equal(shouldTouchSession(fresh,actor,now,true),true);
  assert.equal(shouldTouchSession(fresh,actor,now,false),false);
  assert.equal(sessionValid(fresh,actor,new Date(now.getTime()+1)),false);
  const nearAbsolute={...fresh,last_seen_at:new Date(fresh.expires_at.getTime()-1)};
  assert.equal(sessionDeadlineMs(nearAbsolute),fresh.expires_at.getTime());
  assert.equal(sessionValid(nearAbsolute,actor,fresh.expires_at),false);
});
test('US-003-QA03: legacy eight-hour sessions never revive after thirty minutes idle',()=>{
  const issued=new Date(now.getTime()-3600000),legacy={...session,issued_at:issued,expires_at:new Date(issued.getTime()+28800000),last_seen_at:new Date(now.getTime()-1800000)};
  assert.equal(sessionValid(legacy,actor,now),false);
  assert.equal(shouldTouchSession(legacy,actor,now,true),false);
  assert.equal(sessionValid({...legacy,last_seen_at:new Date(now.getTime()-1799999)},actor,now),true);
});
