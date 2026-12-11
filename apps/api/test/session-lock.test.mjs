import test from 'node:test';
import assert from 'node:assert/strict';
import { IdentityAuthService } from '../src/modules/identity/auth-service.ts';

const token='a'.repeat(43);
const env={BEAHA_PUBLIC_ORIGIN:'https://erp.example.test',AUTH_CSRF_HMAC_KEY:'6'.repeat(64)};
const start=Date.parse('2026-11-27T00:00:00Z');
const user={id:'user',display_name:'Synthetic',mobile_e164:'+919876543210',role_id:'role',active:true,security_version:'2',version:'1'};
const role={id:'role',name:'Synthetic role',active:true,protected:true,auth_epoch:'3'};
function fixture({expiry=100000,idle=60000,clock=[0,0]}={}){
 const events=[];let txCount=0,clockIndex=0;
 const row={user_id:user.id,role_id:role.id,user_security_version:'2',role_auth_epoch:'3',issued_at:new Date(start+expiry-43200000),expires_at:new Date(start+expiry),last_seen_at:new Date(start-idle),revoked_at:null};
 const db={async transaction(fn){
  const n=++txCount;events.push(['begin',n]);
  const tx=table=>{
   let lock='none';
   const q={
    where(){return q;},whereIn(){return q;},select(){return q;},
    forShare(){lock='share';return q;},forUpdate(){lock='update';return q;},
    async first(){
     if(table==='identity_security_guard')return {policy_version:'1',bootstrapped_at:new Date(start)};
     if(table==='identity_users')return user;
     if(table==='identity_roles')return role;
     if(table==='identity_sessions'){events.push(['session',n,lock]);return {...row};}
     throw new Error('Unexpected fixture query');
    },
    async orderBy(){assert.equal(table,'identity_actions as action');return [];},
    async update(value){assert.equal(table,'identity_sessions');events.push(['touch',n,value.last_seen_at.getTime()-start]);return 1;}
   };return q;
  };
  tx.raw=async sql=>{assert.match(sql,/clock_timestamp/);assert.ok(clockIndex<clock.length);const value=clock[clockIndex++];events.push(['time',n,value]);return {rows:[{current_time:new Date(start+value)}]};};
  try{const result=await fn(tx);events.push(['commit',n]);return result;}catch(error){events.push(['rollback',n]);throw error;}
 }};
 const svc=new IdentityAuthService(db,env);
 const work=async()=>{events.push(['work']);return 'ok';};
 return {svc,work,events};
}
test('authorization rejects absolute expiry crossed during final session lock wait',async()=>{
 const {svc,work,events}=fixture({expiry:1000,clock:[0,1000]});
 await assert.rejects(svc.authorize(token,{},work),e=>e.status===401);
 assert.deepEqual(events.filter(e=>['time','session','work','touch','rollback'].includes(e[0])),[['session',1,'none'],['session',1,'none'],['time',1,0],['session',1,'share'],['time',1,1000],['rollback',1]]);
});
test('authorization rejects idle expiry crossed during final lock wait, without touch',async()=>{
 const {svc,work,events}=fixture({idle:7199999,clock:[0,1]});
 await assert.rejects(svc.authorize(token,{interactive:true},work),e=>e.status===401);
 assert.ok(events.some(e=>e[0]==='session'&&e[2]==='update'));
 assert.ok(!events.some(e=>['touch','work'].includes(e[0])));
});
test('touch becoming due after shared lock retries with write lock before owner work',async()=>{
 const {svc,work,events}=fixture({idle:59999,clock:[0,1,2,3]});
 assert.equal(await svc.authorize(token,{interactive:true},work),'ok');
 assert.deepEqual(events.filter(e=>['rollback','touch','work','commit'].includes(e[0])),[['rollback',1],['touch',2,3],['work'],['commit',2]]);
 assert.ok(events.some(e=>e[0]==='session'&&e[1]===1&&e[2]==='share'));
 assert.ok(events.some(e=>e[0]==='session'&&e[1]===2&&e[2]==='update'));
});
test('passive authorized read remains shared and never touches activity',async()=>{
 const {svc,work,events}=fixture({clock:[0,1]});
 assert.equal(await svc.authorize(token,{},work),'ok');
 assert.ok(events.some(e=>e[0]==='session'&&e[2]==='share'));
 assert.ok(!events.some(e=>['touch','rollback'].includes(e[0])));
});
