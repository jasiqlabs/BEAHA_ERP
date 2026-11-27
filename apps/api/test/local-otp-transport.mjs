// Local manual QA only. This file is outside src/ and the production build.
// No fixed/master OTP, provider network call, or production environment selector.
const endpoint='https://backend.aisensy.com/campaign/t1/api/v2';
const syntheticKey='local-qa-transport-only';
const campaign='local-qa';
function invalid(){return new Error('Local QA requires explicit opt-in, a disposable loopback or verified Neon database, HTTPS localhost and distinct test keys.');}
export function prepareLocalQa(env){
  if(env.NODE_ENV!=='test'||env.BEAHA_LOCAL_QA!=='1')throw invalid();
  if(env.BEAHA_MIGRATION_DATABASE_URL||env.BEAHA_OPERATOR_DATABASE_URL||env.BEAHA_TRUSTED_PROXY_IPS)throw invalid();
  if(env.BEAHA_BIND_HOST&&env.BEAHA_BIND_HOST!=='127.0.0.1'||env.BEAHA_PORT&&env.BEAHA_PORT!=='3000')throw invalid();
  if(env.BEAHA_PUBLIC_ORIGIN!=='https://localhost:5173')throw invalid();
  // Do not accept real provider configuration into the local QA process.
  if(Object.keys(env).some(k=>/^(AISENSY_|MSG91_)/.test(k)&&env[k]))throw invalid();
  if(env.OTP_PROVIDER||env.OTP_PROVIDER_ACTIVATED||env.OTP_CONFIG_REVISION)throw invalid();
  let db;try{db=new URL(env.BEAHA_DATABASE_URL);}catch{throw invalid();}
  const loopback=['127.0.0.1','localhost','[::1]'].includes(db.hostname)&&!db.search;
  const neon=db.hostname.endsWith('.neon.tech')&&db.search==='?sslmode=verify-full';
  if(!['postgres:','postgresql:'].includes(db.protocol)||(!loopback&&!neon)||
    db.username!=='beaha_app'||!/^\/beaha_test_manual_[a-z0-9_]+$/.test(db.pathname)||db.hash)throw invalid();
  const keyNames=['OTP_CONFIG_HMAC_KEY','OTP_SUBJECT_HMAC_KEY','OTP_VERIFIER_HMAC_KEY','OTP_REFERENCE_ENCRYPTION_KEY','OTP_RATE_HMAC_KEY','AUTH_CSRF_HMAC_KEY','IDENTITY_CURSOR_HMAC_KEY','IDENTITY_OPERATION_HMAC_KEY'];
  const keys=keyNames.map(k=>env[k]);
  if(keys.some(k=>typeof k!=='string'||!/^[0-9a-f]{64}$/i.test(k))||new Set(keys.map(k=>k.toLowerCase())).size!==keys.length)throw invalid();
  const mobiles=(env.BEAHA_QA_ALLOWED_MOBILES??'').split(',').map(x=>x.trim()).filter(Boolean);
  if(mobiles.length<1||mobiles.length>100||mobiles.some(x=>!/^\+91[6-9][0-9]{9}$/.test(x))||new Set(mobiles).size!==mobiles.length)throw invalid();
  return {allowed:new Set(mobiles),providerEnv:{BEAHA_BIND_HOST:'127.0.0.1',BEAHA_PORT:'3000',OTP_PROVIDER:'aisensy',OTP_PROVIDER_ACTIVATED:'true',OTP_CONFIG_REVISION:'local-qa-v1',AISENSY_API_KEY:syntheticKey,AISENSY_CAMPAIGN_NAME:campaign,AISENSY_AUTH_BUTTON_JSON:'{"button":{"parameters":[{"type":"text","text":"__OTP__"}]}}',AISENSY_ACCEPTANCE_STATUS:'200'}};
}
export function localOtpFetch(allowed,display){
  return async (url,options={})=>{
    // Fail closed for every non-fixture fetch. Never delegate to native fetch.
    if(url===endpoint&&options.method==='HEAD'&&!options.body&&!options.headers)return new Response(null,{status:405});
    if(url==='https://status.aisensy.com/index.json'&&options.method==='GET'&&!options.body&&!options.headers)return Response.json({data:{attributes:{custom_domain:'status.aisensy.com'}},included:[{type:'status_page_resource',attributes:{public_name:'API Campaign',status:'operational',status_not_updated_since:null}}]});
    if(url!==endpoint||options.method!=='POST')throw new Error('External HTTP disabled in local OTP QA.');
    let body;try{body=JSON.parse(options.body);}catch{return new Response('{"status":400}',{status:400});}
    const code=body?.templateParams?.[0];
    if(body?.apiKey!==syntheticKey||body?.campaignName!==campaign||!allowed.has(body?.destination)||
       !Array.isArray(body.templateParams)||body.templateParams.length!==1||typeof code!=='string'||!/^[0-9]{6}$/.test(code)||
       body?.button?.parameters?.[0]?.text!==code)return new Response('{"status":400}',{status:400});
    // The generated challenge code is delivered to the local tester, not a persistent log or HTTP response.
    display({suffix:body.destination.slice(-4),code});
    return new Response('{"status":200}',{status:200});
  };
}
