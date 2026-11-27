import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareLocalQa,localOtpFetch} from './local-otp-transport.mjs';
const mobile='+919876543210';
const env={NODE_ENV:'test',BEAHA_LOCAL_QA:'1',BEAHA_DATABASE_URL:'postgresql://beaha_app:synthetic@127.0.0.1/beaha_test_manual_demo',BEAHA_PUBLIC_ORIGIN:'https://localhost:5173',BEAHA_QA_ALLOWED_MOBILES:mobile};
for(const [i,k] of ['OTP_CONFIG_HMAC_KEY','OTP_SUBJECT_HMAC_KEY','OTP_VERIFIER_HMAC_KEY','OTP_REFERENCE_ENCRYPTION_KEY','OTP_RATE_HMAC_KEY','AUTH_CSRF_HMAC_KEY','IDENTITY_CURSOR_HMAC_KEY','IDENTITY_OPERATION_HMAC_KEY'].entries())env[k]=(i+1).toString(16).repeat(64);
test('explicit test-only local scope and no inherited live provider credentials',()=>{
 const v=prepareLocalQa(env);assert.equal(v.providerEnv.OTP_PROVIDER,'aisensy');assert.equal(v.allowed.has(mobile),true);
 const neonUrl='postgresql://beaha_app:synthetic@ep-odd-hill.aws.neon.tech/beaha_test_manual_demo?sslmode=verify-full';
 assert.equal(prepareLocalQa({...env,BEAHA_DATABASE_URL:neonUrl}).providerEnv.OTP_PROVIDER,'aisensy');
 for(const patch of [{NODE_ENV:'production'},{BEAHA_LOCAL_QA:'0'},{BEAHA_DATABASE_URL:'postgresql://beaha_app:synthetic@127.0.0.1/beaha_prod'},{BEAHA_DATABASE_URL:'postgresql://beaha_app:synthetic@remote.example/beaha_test_manual_demo'},{BEAHA_DATABASE_URL:'postgresql://beaha_app:synthetic@ep-odd-hill.aws.neon.tech/beaha_test_manual_demo'},{BEAHA_DATABASE_URL:'postgresql://beaha_migrator:synthetic@127.0.0.1/beaha_test_manual_demo'},{BEAHA_BIND_HOST:'0.0.0.0'},{BEAHA_PUBLIC_ORIGIN:'https://erp.example.test'},{AISENSY_API_KEY:'not-allowed'},{OTP_PROVIDER:'msg91'},{BEAHA_TRUSTED_PROXY_IPS:'127.0.0.1'},{BEAHA_OPERATOR_DATABASE_URL:'not-allowed'},{BEAHA_QA_ALLOWED_MOBILES:''},{AUTH_CSRF_HMAC_KEY:env.OTP_CONFIG_HMAC_KEY}])assert.throws(()=>prepareLocalQa({...env,...patch}));
});
test('delivers the generated code only to local test sink, without any network fetch',async()=>{
 const v=prepareLocalQa(env),seen=[],fetch=localOtpFetch(v.allowed,x=>seen.push(x));
 const body={apiKey:v.providerEnv.AISENSY_API_KEY,campaignName:v.providerEnv.AISENSY_CAMPAIGN_NAME,destination:mobile,templateParams:['038472'],button:{parameters:[{text:'038472'}]}};
 const url='https://backend.aisensy.com/campaign/t1/api/v2';
 const result=await fetch(url,{method:'POST',body:JSON.stringify(body)});
 assert.equal(result.status,200);assert.equal(await result.text(),'{"status":200}');assert.deepEqual(seen,[{suffix:'3210',code:'038472'}]);
 for(const bad of [{...body,destination:'+919876543211'},{...body,templateParams:['wrong']},{...body,apiKey:'other'},{...body,button:{parameters:[{text:'000000'}]}}])assert.equal((await fetch(url,{method:'POST',body:JSON.stringify(bad)})).status,400);
 await assert.rejects(fetch('https://api.msg91.com/api/v5/widget/sendOtp',{method:'POST',body:'{}'}));
 await assert.rejects(fetch(url,{method:'GET'}));assert.equal(seen.length,1);
 assert.equal((await fetch(url,{method:'HEAD'})).status,405);
 assert.equal((await fetch('https://status.aisensy.com/index.json',{method:'GET'})).status,200);
 await assert.rejects(fetch(url,{method:'HEAD',headers:{secret:'synthetic'}}));
 await assert.rejects(fetch('https://status.aisensy.com/index.json',{method:'POST',body:'{}'}));
 assert.equal(seen.length,1);
});

test('real AiSensy adapter uses the local transport with a fresh generated challenge code',async()=>{
 const {configuredProvider}=await import('../src/modules/identity/otp-provider.ts');
 const {newOtp}=await import('../src/modules/identity/otp-policy.ts');
 const v=prepareLocalQa(env),seen=[],originalFetch=globalThis.fetch;
 globalThis.fetch=localOtpFetch(v.allowed,x=>seen.push(x));
 try{
  const provider=configuredProvider({...env,...v.providerEnv});
  assert.ok(provider);const code=newOtp();assert.match(code,/^[0-9]{6}$/);
  assert.deepEqual(await provider.send(mobile,'Synthetic QA user',code),{kind:'accepted'});
  assert.deepEqual(seen,[{suffix:'3210',code}]);
  const rejected=await provider.send('+919876543211','Synthetic not allowlisted',code);
  assert.equal(rejected.kind,'rejected');assert.equal(seen.length,1);
 }finally{globalThis.fetch=originalFetch;}
});
