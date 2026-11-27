import test from 'node:test';
import assert from 'node:assert/strict';
import { configuredProvider } from '../src/modules/identity/otp-provider.ts';

const common={OTP_CONFIG_HMAC_KEY:'a'.repeat(64),OTP_CONFIG_REVISION:'fixture',OTP_PROVIDER_ACTIVATED:'true'};
const mobile='+919876543210';
const msg91=()=>configuredProvider({...common,OTP_PROVIDER:'msg91',MSG91_AUTH_KEY:'synthetic',MSG91_WIDGET_ID:'fixture'});
const aisensy=()=>configuredProvider({...common,AISENSY_API_KEY:'synthetic',AISENSY_CAMPAIGN_NAME:'fixture',AISENSY_AUTH_BUTTON_JSON:'{"button":{"parameters":[{"type":"text","text":"__OTP__"}]}}',AISENSY_ACCEPTANCE_STATUS:'200'});
async function fixture(replies,run){
  const original=globalThis.fetch,calls=[];
  globalThis.fetch=async (url,options)=>{
    calls.push({url,options,body:JSON.parse(options.body)});
    const reply=replies.shift();
    if(reply instanceof Error)throw reply;
    if(!reply)throw new Error('Unexpected outbound call');
    return new Response(JSON.stringify(reply.body),{status:reply.status??200,headers:{'content-type':'application/json'}});
  };
  try{await run(calls);assert.equal(replies.length,0);}finally{globalThis.fetch=original;}
}
test('AiSensy sends one code in body and button, not a browser token',async()=>{
  await fixture([{body:{status:200}}],async calls=>{
    assert.deepEqual(await aisensy().send(mobile,'Synthetic','001234'),{kind:'accepted'});
    assert.equal(calls.length,1);assert.equal(calls[0].url,'https://backend.aisensy.com/campaign/t1/api/v2');
    assert.deepEqual(calls[0].body.templateParams,['001234']);
    assert.equal(calls[0].body.button.parameters[0].text,'001234');
    assert.equal(calls[0].options.redirect,'error');
    assert.equal(await aisensy().verify(mobile,'not-a-token','001234'),'unavailable');
  });
});
test('AiSensy HTTP 200 without confirmed body is unknown; no blind retry',async()=>{
  await fixture([{body:{message:'unexpected'}}],async calls=>{
    assert.deepEqual(await aisensy().send(mobile,'Synthetic','001234'),{kind:'unknown'});assert.equal(calls.length,1);
  });
});
test('MSG91 uses documented server-side identifier and captures bounded request reference',async()=>{
  await fixture([{body:{type:'success',message:'fixture-request'}}],async calls=>{
    assert.deepEqual(await msg91().send(mobile,'Synthetic'),{kind:'accepted',reference:'fixture-request'});
    assert.equal(calls[0].url,'https://api.msg91.com/api/v5/widget/sendOtp');
    assert.equal(calls[0].body.identifier,mobile.slice(1));assert.equal(calls[0].body.widgetId,'fixture');
    assert.equal(calls[0].options.headers.authkey,'synthetic');
  });
});
test('MSG91 verifies request-specific code then same identifier within one deadline',async()=>{
  await fixture([{body:{type:'success',message:'synthetic.jwt.token'}},{body:{type:'success',message:mobile.slice(1)}}],async calls=>{
    assert.equal(await msg91().verify(mobile,'fixture-request','001234'),'match');
    assert.equal(calls[0].body.reqId,'fixture-request');assert.equal(calls[0].body.otp,'001234');
    assert.equal(calls[1].body['access-token'],'synthetic.jwt.token');assert.equal(calls[0].options.signal,calls[1].options.signal);
  });
});
test('MSG91 verified different identifier is uncertain and not retryable',async()=>{
  await fixture([{body:{type:'success',message:'synthetic.jwt.token'}},{body:{type:'success',message:'919876543211'}}],async()=>assert.equal(await msg91().verify(mobile,'fixture-request','001234'),'unknown'));
});
test('only explicit wrong code can be retried; limits, ambiguous network and token failures cannot',async()=>{
  await fixture([{body:{type:'error',message:'Invalid OTP'}}],async calls=>{assert.equal(await msg91().verify(mobile,'fixture-request','001234'),'no_match');assert.equal(calls.length,1);});
  await fixture([{body:{type:'error',message:'Verification Limit Exceeded'}}],async calls=>{assert.equal(await msg91().verify(mobile,'fixture-request','001234'),'unknown');assert.equal(calls.length,1);});
  await fixture([new Error('synthetic timeout')],async calls=>{assert.equal(await msg91().verify(mobile,'fixture-request','001234'),'unknown');assert.equal(calls.length,1);});
  await fixture([{body:{type:'success',message:'synthetic.jwt.token'}},{body:{type:'error',message:'Access Token Already Verified'}}],async()=>assert.equal(await msg91().verify(mobile,'fixture-request','001234'),'unknown'));
});
test('malformed provider references and unexpected success payloads are not trusted',async()=>{
  await fixture([{body:{type:'success',message:'<not a request>'}}],async()=>assert.deepEqual(await msg91().send(mobile,'Synthetic'),{kind:'unknown'}));
  await fixture([{body:{type:'success',message:'<not a token>'}}],async calls=>{assert.equal(await msg91().verify(mobile,'fixture-request','001234'),'unknown');assert.equal(calls.length,1);});
});
