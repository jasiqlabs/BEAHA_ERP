import test from 'node:test';
import assert from 'node:assert/strict';
import {requestJson,RequestFault} from '../src/shared/api.ts';
import {uncertainOtpRequest} from '../src/modules/identity/form-review.ts';
test('malformed successful write response is unknown, not a confirmed failure',async()=>{
 const original=globalThis.fetch;
 try{for(const status of [200,201,202]){globalThis.fetch=async()=>new Response('not json',{status});await assert.rejects(requestJson('/identity/users',{method:'POST',body:'{}'}),e=>e instanceof RequestFault&&e.status===0&&e.details.code==='INVALID_RESPONSE'&&uncertainOtpRequest(e.status));}}
 finally{globalThis.fetch=original;}
});
test('genuine no-content response and known validation rejection remain distinct',async()=>{
 const original=globalThis.fetch;
 try{globalThis.fetch=async()=>new Response(null,{status:204});assert.equal(await requestJson('/auth/logout',{method:'POST',body:'{}'}),undefined);globalThis.fetch=async()=>new Response(JSON.stringify({error:{code:'VALIDATION',message:'Check details.'}}),{status:422});await assert.rejects(requestJson('/identity/users',{method:'POST',body:'{}'}),e=>e.status===422&&e.details.code==='VALIDATION');}
 finally{globalThis.fetch=original;}
});
