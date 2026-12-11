// Real application service + PostgreSQL, intercepted provider transport only.
// Requires a fresh disposable local PG17 instance and separately provisioned restricted roles.
// Never use live credentials or a non-test database.
import test from 'node:test';
import assert from 'node:assert/strict';
import knex from 'knex';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { IdentityAdminService } from '../src/modules/identity/identity-admin-service.ts';
import { IdentityAuthService } from '../src/modules/identity/auth-service.ts';
import { provisionProtectedAdministrator } from '../src/modules/identity/provision-admin.ts';

const enabled=process.env.BEAHA_ALLOW_DISPOSABLE_DB_TEST==='1';
function urlFor(key,role){
  const u=new URL(process.env[key]??'invalid:');
  assert.ok(['postgresql:','postgres:'].includes(u.protocol));
  const loopback=['localhost','127.0.0.1','[::1]'].includes(u.hostname);
  const neon=u.hostname.endsWith('.neon.tech')&&u.search==='?sslmode=verify-full';
  assert.ok((loopback&&u.search==='')||neon,'Require a disposable loopback or verified Neon TLS test DB.');
  assert.match(u.pathname,/^\/beaha_test_auth_[a-z0-9_]+$/);
  assert.equal(u.username,role);return u;
}
test('US-002 real service on disposable PostgreSQL with synthetic provider transport', {skip:!enabled,timeout:600000},async()=>{
  const migration=urlFor('BEAHA_TEST_MIGRATION_DATABASE_URL','beaha_migrator'),application=urlFor('BEAHA_TEST_APP_DATABASE_URL','beaha_app'),operator=urlFor('BEAHA_TEST_OPERATOR_DATABASE_URL','beaha_operator');
  for(const u of [application,operator])assert.equal(u.host+u.pathname,migration.host+migration.pathname);
  const open=u=>knex({client:'pg',connection:u.toString(),searchPath:['public'],pool:{min:1,max:4},acquireConnectionTimeout:15000});
  const owner=open(migration),db=open(application),op=open(operator),originalFetch=globalThis.fetch;
  const mobile='+919876543210',env={BEAHA_PUBLIC_ORIGIN:'https://erp.example.test',OTP_PROVIDER:'aisensy',OTP_PROVIDER_ACTIVATED:'true',OTP_CONFIG_REVISION:'fixture',OTP_CONFIG_HMAC_KEY:'1'.repeat(64),OTP_SUBJECT_HMAC_KEY:'2'.repeat(64),OTP_VERIFIER_HMAC_KEY:'3'.repeat(64),OTP_REFERENCE_ENCRYPTION_KEY:'4'.repeat(64),OTP_RATE_HMAC_KEY:'5'.repeat(64),AUTH_CSRF_HMAC_KEY:'6'.repeat(64),AISENSY_API_KEY:'synthetic',AISENSY_CAMPAIGN_NAME:'fixture',AISENSY_AUTH_BUTTON_JSON:'{"button":{"parameters":[{"type":"text","text":"__OTP__"}]}}',AISENSY_ACCEPTANCE_STATUS:'200'};
  let sends=0,code,providerDown=false;
  globalThis.fetch=async(url,options)=>{
    if(url==='https://status.aisensy.com/index.json'&&options.method==='GET')return Response.json({data:{attributes:{custom_domain:'status.aisensy.com'}},included:[{type:'status_page_resource',attributes:{public_name:'API Campaign',status:providerDown?'downtime':'operational',status_not_updated_since:null}}]});
    if(url==='https://backend.aisensy.com/campaign/t1/api/v2'&&options.method==='HEAD')return new Response(null,{status:providerDown?503:405});
    assert.equal(url,'https://backend.aisensy.com/campaign/t1/api/v2');
    const payload=JSON.parse(options.body);assert.ok([mobile,'+919876543212','+919876543214'].includes(payload.destination),'Only synthetic allowlisted destinations');
    sends++;code=payload.templateParams[0];return new Response('{"status":200}',{status:200});
  };
  try{
    const version=await owner.raw('SHOW server_version_num');assert.match(String(version.rows[0].server_version_num),/^(17|18)[0-9]{4}$/);
    const existing=await owner.raw("SELECT count(*)::int AS n FROM pg_tables WHERE schemaname NOT IN ('pg_catalog','information_schema') AND schemaname NOT LIKE 'pg_%'");
    assert.equal(existing.rows[0].n,0);
    for(const name of ['001_identity_foundation.mjs','002_identity_auth.mjs','003_identity_users.mjs','004_identity_lifecycle.mjs','005_identity_roles.mjs','006_identity_role_status.mjs','114_identity_session_duration.mjs'])await owner.migrate.up({name,directory:fileURLToPath(new URL('../../../database/migrations/',import.meta.url)),loadExtensions:['.mjs']});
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
    const sessionRow=await owner('identity_sessions').first('issued_at','expires_at');
    assert.equal(sessionRow.expires_at.getTime()-sessionRow.issued_at.getTime(),43200000);
    const disabled=new IdentityAuthService(db,{...env,OTP_PROVIDER_ACTIVATED:'false'});
    assert.equal((await disabled.me(login.token)).user.id,login.user.id);
    await assert.rejects(disabled.request(mobile,'127.0.0.1'),e=>e.status===503);
    // QA11: independent provider outage before any account/subject lookup, no message or session side effects.
    providerDown=true;
    const outage=new IdentityAuthService(db,env);
    const beforeSubjects=await owner('identity_otp_subject').count('* as n').first(),beforeChallenges=await owner('identity_otp_challenges').count('* as n').first(),beforeSends=sends;
    for(const number of [mobile,'+919876543213'])await assert.rejects(outage.request(number,'127.0.0.1'),e=>e.status===503&&e.safe.code==='SIGN_IN_UNAVAILABLE');
    await assert.rejects(outage.resend(f.flowRef,'127.0.0.1'),e=>e.status===503&&e.safe.code==='SIGN_IN_UNAVAILABLE');
    assert.deepEqual(await owner('identity_otp_subject').count('* as n').first(),beforeSubjects);
    assert.deepEqual(await owner('identity_otp_challenges').count('* as n').first(),beforeChallenges);
    assert.equal(sends,beforeSends);
    assert.equal((await outage.me(login.token)).user.id,login.user.id);
    providerDown=false;
    // US-004/005/006/007: actual service commands under the existing isolated root session.
    const admin=new IdentityAdminService(svc,{...env,IDENTITY_CURSOR_HMAC_KEY:'7'.repeat(64),IDENTITY_OPERATION_HMAC_KEY:'8'.repeat(64)});
    const req={token:login.token,csrf:login.csrfToken},key=()=>randomUUID();
    const roles=await admin.roles(req,{});assert.equal(roles.items.length,12);
    const protectedRole=roles.items.find(r=>r.protected);assert.ok(protectedRole);
    const createRole={name:'Synthetic QA role',description:'Fixture',actionKeys:['identity.users.view'],requestKey:key()};
    const ordinary=await admin.createRole(req,createRole);
    assert.deepEqual(ordinary.actionKeys,['identity.users.view']);
    assert.equal((await admin.createRole(req,createRole)).id,ordinary.id);
    await assert.rejects(admin.createRole(req,{...createRole,name:'synthetic qa role',requestKey:key()}),e=>e.safe?.code==='DUPLICATE_ROLE');
    await assert.rejects(admin.createRole(req,{...createRole,name:'Future grants',actionKeys:['future.module.view'],requestKey:key()}),e=>e.status===422);
    await assert.rejects(admin.editRole(req,protectedRole.id,{name:'Protected attempt',expectedVersion:protectedRole.version,requestKey:key()}),e=>e.safe?.code==='PROTECTED_ACCOUNT');
    const copy=await admin.createRole(req,{name:'Synthetic role copy',description:'Fixture',copyFromRoleId:ordinary.id,actionKeys:[],requestKey:key()});
    assert.deepEqual(copy.actionKeys,[]);assert.deepEqual((await admin.role(req,ordinary.id)).actionKeys,['identity.users.view']);
    const userBody={name:'Synthetic QA staff',mobile:'+919876543212',roleId:ordinary.id,active:true,requestKey:key()};
    const staff=await admin.createUser(req,userBody);
    // US-002-QA05/07; synthetic subject timestamp fixture, not an app authentication bypass.
    const firstStaff=await svc.request(userBody.mobile,'127.0.0.1'),oldCode=code;
    const wrong=oldCode==='000000'?'111111':'000000';
    for(let attempt=0;attempt<5;attempt++)await assert.rejects(svc.verify(firstStaff.flowRef,wrong,'127.0.0.1'),e=>e.status===401);
    await assert.rejects(svc.verify(firstStaff.flowRef,oldCode,'127.0.0.1'),e=>e.status===401);
    const firstRow=await owner('identity_otp_challenges').where({id:firstStaff.flowRef}).first();
    assert.equal(firstRow.state,'invalidated');assert.equal(firstRow.attempt_count,5);
    await owner('identity_otp_subject').where({subject_key:firstRow.subject_key}).update({last_requested_at:owner.raw("clock_timestamp()-interval '61 seconds'")});
    const staffFlow=await svc.resend(firstStaff.flowRef,'127.0.0.1'),staffCode=code;
    await assert.rejects(svc.verify(firstStaff.flowRef,oldCode,'127.0.0.1'),e=>e.status===401);
    const staffLogin=await svc.verify(staffFlow.flowRef,staffCode,'127.0.0.1');
    const staffReq={token:staffLogin.token,csrf:staffLogin.csrfToken};
    assert.ok((await admin.users(staffReq,{})).items.some(u=>u.id===staff.id));
    await assert.rejects(admin.editUser(staffReq,staff.id,{name:'Denied',expectedVersion:staff.version,requestKey:key()}),e=>e.status===403);
    assert.equal((await admin.createUser(req,userBody)).id,staff.id);
    await assert.rejects(admin.createUser(req,{...userBody,mobile:'98765 43212',requestKey:key()}),e=>e.safe?.code==='DUPLICATE_MOBILE');
    await assert.rejects(admin.createUser(req,{...userBody,mobile:'+919876543213',roleId:protectedRole.id,requestKey:key()}),e=>e.status===403);
    assert.ok((await admin.users(req,{search:'Synthetic QA staff'})).items.some(u=>u.id===staff.id));
    const edit={name:'Synthetic QA renamed',expectedVersion:staff.version,requestKey:key()};
    const edited=await admin.editUser(req,staff.id,edit);
    assert.equal((await admin.operation(req,edit.requestKey,{action:'identity.users.edit'})).resultRef,staff.id);
    assert.equal((await admin.editUser(req,staff.id,edit)).version,edited.version);
    await assert.rejects(admin.editUser(req,staff.id,{name:'Stale edit',expectedVersion:staff.version,requestKey:key()}),e=>e.safe?.code==='STALE_RECORD');
    await assert.rejects(admin.editUser(req,staff.id,{mobile:'+919876543214',expectedVersion:edited.version,requestKey:key()}),e=>e.status===422);
    const changed=await admin.editUser(req,staff.id,{mobile:'+919876543214',identityChecked:true,expectedVersion:edited.version,requestKey:key()});
    assert.equal(changed.mobileDisplay,'+919876543214');
    await assert.rejects(svc.me(staffLogin.token),e=>e.status===401);
    const changedFlow=await svc.request(changed.mobileDisplay,'127.0.0.1');
    const changedLogin=await svc.verify(changedFlow.flowRef,code,'127.0.0.1');
    const history=await admin.userHistory(req,staff.id,{});assert.ok(history.items.length>=3);
    const oldRole=await admin.role(req,ordinary.id);
    const off={active:false,expectedVersion:changed.version,requestKey:key()};
    const inactive=await admin.userStatus(req,staff.id,off);assert.equal(inactive.active,false);
    await assert.rejects(svc.me(changedLogin.token),e=>e.status===401);
    assert.equal((await admin.operation(req,off.requestKey,{action:'identity.users.change_status'})).resultRef,staff.id);
    await assert.rejects(admin.roleStatus(req,ordinary.id,{active:false,expectedVersion:oldRole.version,expectedAssignmentRevision:oldRole.assignmentRevision,expectedAffectedCount:oldRole.assignedCount,requestKey:key()}),e=>e.safe?.code==='STALE_MEMBERSHIP');
    const active=await admin.userStatus(req,staff.id,{active:true,expectedVersion:inactive.version,requestKey:key()});assert.equal(active.active,true);
    await assert.rejects(svc.me(changedLogin.token),e=>e.status===401);
    const changedRow=await owner('identity_otp_challenges').where({id:changedFlow.flowRef}).first();
    await owner('identity_otp_subject').where({subject_key:changedRow.subject_key}).update({last_requested_at:owner.raw("clock_timestamp()-interval '61 seconds'")});
    const reactivatedFlow=await svc.request(changed.mobileDisplay,'127.0.0.1');
    const reactivatedLogin=await svc.verify(reactivatedFlow.flowRef,code,'127.0.0.1');
    const reactivatedReq={token:reactivatedLogin.token,csrf:reactivatedLogin.csrfToken};
    const reviewed=await admin.role(req,ordinary.id);
    const grantEdit={actionKeys:[],expectedVersion:reviewed.version,expectedAssignmentRevision:reviewed.assignmentRevision,requestKey:key()};
    const granted=await admin.editRole(req,ordinary.id,grantEdit);assert.deepEqual(granted.actionKeys,[]);
    await assert.rejects(admin.users(reactivatedReq,{}),e=>e.status===403);
    assert.equal((await svc.me(reactivatedLogin.token)).deliveredActions.includes('identity.users.view'),false);
    assert.equal((await admin.operation(req,grantEdit.requestKey,{action:'identity.roles.edit'})).resultRef,ordinary.id);
    await assert.rejects(admin.editRole(req,ordinary.id,{name:'Stale role',expectedVersion:reviewed.version,requestKey:key()}),e=>e.safe?.code==='STALE_RECORD');
    assert.ok((await admin.roleUsers(req,ordinary.id,{})).items.some(u=>u.id===staff.id));
    assert.ok((await admin.roleHistory(req,ordinary.id,{})).items.length>=2);
    const disabledRole=await admin.roleStatus(req,ordinary.id,{active:false,expectedVersion:granted.version,expectedAssignmentRevision:granted.assignmentRevision,expectedAffectedCount:granted.assignedCount,requestKey:key()});
    assert.equal(disabledRole.active,false);
    await assert.rejects(svc.me(reactivatedLogin.token),e=>e.status===401);
    await assert.rejects(admin.createUser(req,{...userBody,mobile:'+919876543215',requestKey:key()}),e=>e.safe?.code==='ROLE_INACTIVE');
    const restored=await admin.roleStatus(req,ordinary.id,{active:true,expectedVersion:disabledRole.version,expectedAssignmentRevision:disabledRole.assignmentRevision,expectedAffectedCount:disabledRole.assignedCount,requestKey:key()});
    assert.equal(restored.active,true);
    await assert.rejects(svc.me(reactivatedLogin.token),e=>e.status===401);
    await assert.rejects(admin.userStatus(req,login.user.id,{active:false,expectedVersion:(await admin.user(req,login.user.id)).version,requestKey:key()}),e=>e.safe?.code==='PROTECTED_ACCOUNT');
    // US-004-QA10: deliberate audit failure in this fresh synthetic database only.
    await owner.raw("CREATE FUNCTION beaha_test_identity_audit_fault() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'synthetic QA audit fault'; END; $$");
    await owner.raw("CREATE TRIGGER beaha_test_identity_audit_fault BEFORE INSERT ON identity_audit FOR EACH ROW EXECUTE FUNCTION beaha_test_identity_audit_fault()");
    try {
      const prior=await admin.user(req,staff.id);
      await assert.rejects(admin.editUser(req,staff.id,{name:'Must roll back',expectedVersion:prior.version,requestKey:key()}));
      assert.equal((await admin.user(req,staff.id)).name,prior.name);
      assert.equal((await admin.user(req,staff.id)).version,prior.version);
    }finally{
      await owner.raw('DROP TRIGGER beaha_test_identity_audit_fault ON identity_audit');
      await owner.raw('DROP FUNCTION beaha_test_identity_audit_fault()');
    }
    await assert.rejects(svc.logout(login.token,'invalid'),e=>e.status===403);
    await svc.logout(login.token,login.csrfToken);await assert.rejects(svc.me(login.token),e=>e.status===401);
    const row=await owner('identity_otp_challenges').where({id:f.flowRef}).first();
    assert.equal(row.state,'consumed');assert.equal(row.verifier_digest,null);
  }finally{globalThis.fetch=originalFetch;await Promise.all([owner.destroy(),db.destroy(),op.destroy()]);}
});
