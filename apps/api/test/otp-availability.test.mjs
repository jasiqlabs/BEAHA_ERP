import test from 'node:test';
import assert from 'node:assert/strict';
import {createOtpAvailability} from '../src/modules/identity/otp-availability.ts';

const campaign='https://backend.aisensy.com/campaign/t1/api/v2',widget='https://api.msg91.com/api/v5/widget/sendOtp',status='https://status.aisensy.com/index.json';
function report(state,stale=null,name='API Campaign'){
  return {data:{attributes:{custom_domain:'status.aisensy.com'}},included:[{type:'status_page_resource',attributes:{public_name:name,status:state,status_not_updated_since:stale}}]};
}
function fixture({http=405,reportBody=report('operational'),failure}={}){
  const calls=[];
  const request=async(url,init)=>{
    calls.push({url,init});assert.equal(init.redirect,'manual');assert.equal(init.cache,'no-store');assert.ok(init.signal instanceof AbortSignal);
    assert.equal(init.body,undefined);assert.equal(init.headers,undefined);
    if(url===status){assert.equal(init.method,'GET');return Response.json(reportBody);}
    assert.ok([campaign,widget].includes(url));assert.equal(init.method,'HEAD');if(failure)throw failure;return new Response(null,{status:http});
  };
  return {calls,request};
}
test('AiSensy current campaign outage/maintenance blocks all callers without sending an OTP',async()=>{
  for(const state of ['downtime','maintenance']){const f=fixture({reportBody:report(state)});const check=createOtpAvailability('aisensy',f.request);assert.equal(await check(),true);assert.deepEqual(f.calls.map(c=>c.url).sort(),[campaign,status].sort());}
});
test('unrelated, stale, degraded or malformed status cannot claim a global outage',async()=>{
  for(const reportBody of [report('downtime',null,'Dashboard'),report('downtime','2026-01-01'),report('degraded'),{},report('operational')]){const f=fixture({reportBody});assert.equal(await createOtpAvailability('aisensy',f.request)(),false);}
});
test('MSG91 and AiSensy independently detect explicit gateway unavailability',async()=>{
  for(const kind of ['aisensy','msg91'])for(const http of [502,503,504]){const f=fixture({http});assert.equal(await createOtpAvailability(kind,f.request)(),true);assert.equal(f.calls.filter(c=>c.url!==status).length,1);if(kind==='msg91')assert.equal(f.calls.length,1);}
});
test('HEAD auth/method/redirect/ordinary replies are inconclusive and do not disable login',async()=>{
  for(const http of [200,301,400,401,403,404,405,429,500]){const f=fixture({http});assert.equal(await createOtpAvailability('msg91',f.request)(),false);}
});
test('connection failure is unavailable, arbitrary errors and stale status are inconclusive',async()=>{
  const down=fixture({failure:new TypeError('fetch failed',{cause:{code:'ECONNREFUSED'}})});assert.equal(await createOtpAvailability('msg91',down.request)(),true);
  const unknown=fixture({failure:new Error('unclassified')});assert.equal(await createOtpAvailability('msg91',unknown.request)(),false);
});
test('concurrent checks share one probe and recover after the bounded cache expires',async()=>{
  let now=0,http=503,calls=0;const check=createOtpAvailability('msg91',async()=>{calls++;return new Response(null,{status:http});},()=>now);
  assert.deepEqual(await Promise.all(Array.from({length:20},()=>check())),Array(20).fill(true));assert.equal(calls,1);
  http=405;now=29999;assert.equal(await check(),true);assert.equal(calls,1);
  now=30000;assert.equal(await check(),false);assert.equal(calls,2);
});
test('malformed, excessive or unreachable official feed is inconclusive, not a false outage',async()=>{
  for(const result of [()=>new Response('invalid json'),()=>new Response('x'.repeat(262145)),()=>{throw Error('unreachable');}]){
    const check=createOtpAvailability('aisensy',async(url)=>url===status?result():new Response(null,{status:405}));assert.equal(await check(),false);
  }
});
test('probe boundary never includes account data, authorization or a send operation',async()=>{
  for(const kind of ['aisensy','msg91']){
    const f=fixture();assert.equal(await createOtpAvailability(kind,f.request)(),false);
    assert.equal(f.calls.length,kind==='aisensy'?2:1);
    for(const {url,init} of f.calls){
      assert.equal(init.method,url===status?'GET':'HEAD');assert.equal(init.body,undefined);assert.equal(init.headers,undefined);
      assert.equal(init.redirect,'manual');assert.equal(init.cache,'no-store');assert.ok(init.signal instanceof AbortSignal);
    }
    assert.ok(f.calls.every(c=>c.init.signal===f.calls[0].init.signal));
  }
});
