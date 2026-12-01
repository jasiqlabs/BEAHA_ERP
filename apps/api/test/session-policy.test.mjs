import test from 'node:test';
import assert from 'node:assert/strict';
import { sessionValid, shouldTouchSession, activeMeRequest, browserCookie, sessionCookie } from '../src/modules/identity/session-policy.ts';
const now=new Date('2026-11-27T00:00:00Z');
const actor={user:{security_version:'2',active:true},role:{id:'role',auth_epoch:'3',active:true}};
const session={user_security_version:'2',role_id:'role',role_auth_epoch:'3',expires_at:new Date(now.getTime()+100000),last_seen_at:new Date(now.getTime()-60000),revoked_at:null};
test('current session valid; explicit activity can touch only at coalescing boundary',()=>{
  assert.equal(sessionValid(session,actor,now),true);
  assert.equal(shouldTouchSession(session,actor,now,false),false);
  assert.equal(shouldTouchSession(session,actor,now,true),true);
  assert.equal(shouldTouchSession({...session,last_seen_at:new Date(now.getTime()-59999)},actor,now,true),false);
});
test('exact absolute and idle boundaries fail closed',()=>{
  for(const row of [{...session,expires_at:now},{...session,last_seen_at:new Date(now.getTime()-1800000)},{...session,revoked_at:now}]){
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
  assert.equal(sessionCookie(token,28800),'__Host-beaha_session='+token+'; Path=/; Max-Age=28800; HttpOnly; Secure; SameSite=Lax');
  assert.equal(sessionCookie('',0),'__Host-beaha_session=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax');
  assert.throws(()=>sessionCookie('bad',28800));
});

import {PolicyStreams} from '../src/modules/identity/policy-streams.ts';
import {EventEmitter} from 'node:events';
function streamResponse(){const r=Object.assign(new EventEmitter(),{chunks:[],headers:{},destroyed:false,writableEnded:false,setHeader(k,v){this.headers[k]=v;},flushHeaders(){},write(v){this.chunks.push(v);return true;},end(){this.writableEnded=true;this.emit('close');},destroy(){this.destroyed=true;this.emit('close');}});return r;}
test('policy stream caps connections, does not expose identifiers, and closes revoked sessions',()=>{const h=new PolicyStreams(2,1),a=streamResponse(),b=streamResponse(),c=streamResponse();try{const x={session:'digest-a',actor:'actor-a',ttlMs:60000,epoch:h.epoch};assert.equal(h.attach(a,x),'attached');assert.equal(h.attach(c,x),'full');assert.equal(h.attach(b,{...x,session:'digest-b',actor:'actor-b'}),'attached');h.revokeSession('digest-a');assert.equal(a.writableEnded,true);assert.equal(b.writableEnded,false);assert.equal(h.size,1);assert.equal(a.chunks.join('').includes('digest-a'),false);h.invalidatePolicy();assert.equal(b.writableEnded,true);assert.equal(h.size,0);assert.equal(h.attach(c,x),'closed');assert.match(c.chunks.join(''),/recheck/);}finally{h.shutdown();}});
test('policy streams release capacity on client disconnect and shutdown',()=>{const h=new PolicyStreams(1,1),a=streamResponse(),b=streamResponse();const x={session:'digest',actor:'actor',ttlMs:60000,epoch:h.epoch};try{assert.equal(h.attach(a,x),'attached');a.emit('close');assert.equal(h.size,0);assert.equal(h.attach(b,x),'attached');h.shutdown();assert.equal(b.writableEnded,true);assert.equal(h.size,0);}finally{h.shutdown();}});
