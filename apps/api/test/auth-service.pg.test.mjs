// Real application service + PostgreSQL, intercepted provider transport only.
// Requires a fresh disposable local PG17 instance and separately provisioned restricted roles.
// Never use live credentials or a non-test database.
import test from 'node:test';
import assert from 'node:assert/strict';
import knex from 'knex';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { IdentityAuthService } from '../src/modules/identity/auth-service.ts';
import { provisionProtectedAdministrator } from '../src/modules/identity/provision-admin.ts';

const enabled=process.env.BEAHA_ALLOW_DISPOSABLE_DB_TEST==='1';
function urlFor(key,role){
  const u=new URL(process.env[key]??'invalid:');
  assert.ok(['postgresql:','postgres:'].includes(u.protocol));
  const loopback=['localhost','127.0.0.1','[::1]'].includes(u.hostname);
  assert.ok(loopback && u.search === '','Require a disposable loopback test DB.');
  assert.match(u.pathname,/^\/beaha_test_auth_[a-z0-9_]+$/);
  assert.equal(u.username,role);return u;
}
test('US-002 real service on disposable PostgreSQL with synthetic provider transport', {skip:!enabled,timeout:180000},async()=>{
  const migration=urlFor('BEAHA_TEST_MIGRATION_DATABASE_URL','beaha_migrator'),application=urlFor('BEAHA_TEST_APP_DATABASE_URL','beaha_app'),operator=urlFor('BEAHA_TEST_OPERATOR_DATABASE_URL','beaha_operator');
  for(const u of [application,operator])assert.equal(u.host+u.pathname,migration.host+migration.pathname);
  const open=u=>knex({client:'pg',connection:u.toString(),searchPath:['public'],pool:{min:0,max:4},acquireConnectionTimeout:5000});
  const owner=open(migration),db=open(application),op=open(operator),originalFetch=globalThis.fetch;
  const mobile='+919876543210',env={BEAHA_PUBLIC_ORIGIN:'https://erp.example.test',OTP_PROVIDER:'aisensy',OTP_PROVIDER_ACTIVATED:'true',OTP_CONFIG_REVISION:'fixture',OTP_CONFIG_HMAC_KEY:'1'.repeat(64),OTP_SUBJECT_HMAC_KEY:'2'.repeat(64),OTP_VERIFIER_HMAC_KEY:'3'.repeat(64),OTP_REFERENCE_ENCRYPTION_KEY:'4'.repeat(64),OTP_RATE_HMAC_KEY:'5'.repeat(64),AUTH_CSRF_HMAC_KEY:'6'.repeat(64),AISENSY_API_KEY:'synthetic',AISENSY_CAMPAIGN_NAME:'fixture',AISENSY_AUTH_BUTTON_JSON:'{"button":{"parameters":[{"type":"text","text":"__OTP__"}]}}',AISENSY_ACCEPTANCE_STATUS:'200'};
  let sends=0,code;
  globalThis.fetch=async(url,options)=>{
    assert.equal(url,'https://backend.aisensy.com/campaign/t1/api/v2');
    const payload=JSON.parse(options.body);assert.equal(payload.destination,mobile);
    sends++;code=payload.templateParams[0];return new Response('{"status":200}',{status:200});
  };
  try{
    const version=await owner.raw('SHOW server_version_num');assert.match(String(version.rows[0].server_version_num),/^17[0-9]{4}$/);
    const existing=await owner.raw("SELECT count(*)::int AS n FROM pg_tables WHERE schemaname NOT IN ('pg_catalog','information_schema') AND schemaname NOT LIKE 'pg_%'");
    assert.equal(existing.rows[0].n,0);
    for(const name of ['001_identity_foundation.mjs','002_identity_auth.mjs','003_identity_users.mjs','004_identity_lifecycle.mjs','005_identity_roles.mjs','006_identity_role_status.mjs'])await owner.migrate.up({name,directory:fileURLToPath(new URL('../../../database/migrations/',import.meta.url)),loadExtensions:['.mjs']});
    for(const name of ['001_identity_foundation.sql','002_identity_auth.sql','003_identity_users.sql','004_identity_lifecycle.sql','005_identity_roles.sql','006_identity_role_status.sql'])await owner.raw(readFileSync(new URL('../../../database/privileges/'+name,import.meta.url),'utf8'));
    assert.equal(await provisionProtectedAdministrator(op,'Synthetic operator',mobile),'INITIALIZED');
    const svc=new IdentityAuthService(db,env);
    await assert.rejects(svc.request('123','127.0.0.1'),e=>e.status===422);
    const f=await svc.request(mobile,'127.0.0.1');assert.equal(sends,1);
    await assert.rejects(svc.resend(f.flowRef,'127.0.0.1'),e=>e.status===429);
    const shadow=await svc.request('+919876543211','127.0.0.1');assert.equal(sends,1);assert.equal(shadow.message,f.message);
    await assert.rejects(svc.verify(shadow.flowRef,code,'127.0.0.1'),e=>e.status===401);
    const attempts=await Promise.allSettled([svc.verify(f.flowRef,code,'127.0.0.1'),svc.verify(f.flowRef,code,'127.0.0.1')]);
    const signed=attempts.filter(a=>a.status==='fulfilled');assert.equal(signed.length,1);
    const login=signed[0].value;assert.equal((await svc.me(login.token)).user.mobileDisplay,mobile);
    assert.equal((await owner('identity_sessions').count('* as n').first()).n,'1');
    const disabled=new IdentityAuthService(db,{...env,OTP_PROVIDER_ACTIVATED:'false'});
    assert.equal((await disabled.me(login.token)).user.id,login.user.id);
    await assert.rejects(disabled.request(mobile,'127.0.0.1'),e=>e.status===503);
    await assert.rejects(svc.logout(login.token,'invalid'),e=>e.status===403);
    await svc.logout(login.token,login.csrfToken);await assert.rejects(svc.me(login.token),e=>e.status===401);
    const row=await owner('identity_otp_challenges').where({id:f.flowRef}).first();
    assert.equal(row.state,'consumed');assert.equal(row.verifier_digest,null);
  }finally{globalThis.fetch=originalFetch;await Promise.all([owner.destroy(),db.destroy(),op.destroy()]);}
});
