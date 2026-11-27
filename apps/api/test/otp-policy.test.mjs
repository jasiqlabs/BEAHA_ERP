import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeMobile,requireCode,requireFlow,requireBody,requireOrigin,sourceAddress,secret,digest,subjectKey,verifier,equal,newOtp,newSession,sessionDigest,csrfToken,csrfMatches,sealReference,openReference,windowCounter,OTP_POLICY} from '../src/modules/identity/otp-policy.ts';
import {configuredProvider,campaignButton} from '../src/modules/identity/otp-provider.ts';
const key=Buffer.alloc(32,7), other=Buffer.alloc(32,8);
const flow='15c68f16-0b4c-43cb-8f5e-34d40d9518af',fp='a'.repeat(64);
test('mobile normalization and field-specific rejection',()=>{
  assert.equal(normalizeMobile('98765 43210'),'+919876543210');
  assert.equal(normalizeMobile('+91 (98765) 43210'),'+919876543210');
  for(const n of [null,9876543210,'919876543210','+19876543210','9876543210\n','0000000000'])assert.throws(()=>normalizeMobile(n),e=>e.safe.field==='mobile');
});
test('strict ASCII OTP, UUID and body shape',()=>{
  assert.equal(requireCode('001234'),'001234');assert.equal(requireFlow(flow),flow);
  for(const c of ['12345','1234567','१२३४५६',123456,' 123456'])assert.throws(()=>requireCode(c));
  assert.throws(()=>requireFlow('forged'));assert.throws(()=>requireBody({mobile:'a',role:'root'},['mobile']));
});
test('exact same-origin and JSON, no cross-site trust',()=>{
  requireOrigin('https://erp.example.test','https://erp.example.test','same-origin','application/json');
  assert.throws(()=>requireOrigin('https://evil.example.test','https://erp.example.test','same-origin','application/json'));
  assert.throws(()=>requireOrigin('https://erp.example.test','https://erp.example.test','cross-site','application/json'));
  assert.throws(()=>requireOrigin('https://erp.example.test','https://erp.example.test','same-origin','text/plain'));
  assert.equal(sourceAddress('::ffff:127.0.0.1'),'127.0.0.1');assert.throws(()=>sourceAddress('fake'));
});
test('OTP digest binds purpose, subject, flow, config and code',()=>{
  const s=subjectKey(key,'+919876543210'),v=verifier(key,flow,s,fp,'001234');
  assert.ok(equal(v,verifier(key,flow,s,fp,'001234')));
  for(const candidate of [verifier(key,flow,s,fp,'001235'),verifier(other,flow,s,fp,'001234'),verifier(key,flow,s,'b'.repeat(64),'001234'),verifier(key,flow,subjectKey(key,'+919876543211'),fp,'001234'),verifier(key,'different',s,fp,'001234')])assert.ok(!equal(v,candidate));
  assert.ok(!equal(v,Buffer.alloc(1)));assert.equal(secret('bad'),undefined);assert.equal(secret('a'.repeat(64)).length,32);
});
test('random code and session are correctly shaped and CSRF is session bound',()=>{
  for(let i=0;i<20;i++)assert.match(newOtp(),/^[0-9]{6}$/);
  const a=newSession(),b=newSession();assert.match(a,/^[A-Za-z0-9_-]{43}$/);assert.notEqual(a,b);
  assert.equal(sessionDigest(a).length,32);assert.ok(csrfMatches(key,a,csrfToken(key,a)));assert.ok(!csrfMatches(key,b,csrfToken(key,a)));assert.ok(!csrfMatches(other,a,csrfToken(key,a)));
});
test('provider request reference encrypted, authenticated and challenge-bound',()=>{
  const ref='synthetic-request-id',sealed=sealReference(key,flow,fp,ref);
  assert.ok(!sealed.includes(Buffer.from(ref)));assert.equal(openReference(key,flow,fp,sealed),ref);
  assert.throws(()=>openReference(key,'other',fp,sealed));assert.throws(()=>openReference(other,flow,fp,sealed));
  const altered=Buffer.from(sealed);altered[30]^=1;assert.throws(()=>openReference(key,flow,fp,altered));
});
test('counter reset uses authoritative boundary',()=>{
  const start=new Date('2026-01-01T00:00:00Z'),before=new Date(start.getTime()+899999),after=new Date(start.getTime()+900000);
  assert.deepEqual(windowCounter(before,start,5,900),{start,count:5});assert.deepEqual(windowCounter(after,start,5,900),{start:after,count:0});
  assert.equal(OTP_POLICY.attempts,5);assert.equal(OTP_POLICY.expiresSeconds,300);
});
test('provider selection fails closed, no silent fallback',()=>{
  const env={OTP_CONFIG_HMAC_KEY:'a'.repeat(64),OTP_CONFIG_REVISION:'synthetic',MSG91_AUTH_KEY:'fixture',MSG91_WIDGET_ID:'fixture'};
  assert.equal(configuredProvider(env),undefined);assert.equal(configuredProvider({...env,OTP_PROVIDER:'msg91'}),undefined);
  assert.equal(configuredProvider({...env,OTP_PROVIDER:'unknown',OTP_PROVIDER_ACTIVATED:'true'}),undefined);
  const a=configuredProvider({...env,OTP_PROVIDER:'msg91',OTP_PROVIDER_ACTIVATED:'true'});
  assert.equal(a.kind,'msg91');assert.notEqual(a.fingerprint,configuredProvider({...env,OTP_PROVIDER:'msg91',OTP_PROVIDER_ACTIVATED:'true',OTP_CONFIG_REVISION:'changed'}).fingerprint);
});
test('campaign button fragment accepts only one text marker and no transport fields',()=>{
  assert.ok(campaignButton('{"button":{"parameters":[{"type":"text","text":"__OTP__"}]}}'));
  for(const value of ['{}','{"button":{"text":"000000"}}','{"button":{"text":"__OTP__","url":"https://example.test"}}','{"button":{"text":"__OTP__","parameters":[{"text":"__OTP__"}]}}','{"button":{"text":"__OTP__"},"apiKey":"override"}'])assert.equal(campaignButton(value),undefined);
});
