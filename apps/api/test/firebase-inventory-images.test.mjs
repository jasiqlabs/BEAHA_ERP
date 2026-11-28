import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,verify,createHash} from 'node:crypto';
import {FirebaseInventoryImages} from '../src/platform/firebase-inventory-images.ts';
const {privateKey,publicKey}=generateKeyPairSync('rsa',{modulusLength:2048});
const env={FIREBASE_CLIENT_EMAIL:'inventory@test-project.iam.gserviceaccount.com',FIREBASE_PRIVATE_KEY:privateKey.export({type:'pkcs8',format:'pem'}).toString().replace(/\n/g,'\\n'),BEAHA_INVENTORY_STORAGE_BUCKET:'test-private-inventory'};
const data=Buffer.from('synthetic jpeg'),hash=createHash('sha256').update(data).digest();
const unavailable=e=>e.kind==='UNAVAILABLE';
test('cloud write/read/delete use only fixed Google endpoints, authenticated private object and create-only precondition',async()=>{
 const calls=[],objects=new Map();
 const store=new FirebaseInventoryImages(env,async(input,init)=>{
  const url=new URL(input);calls.push([url,init]);
  assert.equal(init.redirect,'error');assert.ok(init.signal);
  if(url.hostname==='oauth2.googleapis.com'){
   const assertion=init.body.get('assertion'),[head,payload,sig]=assertion.split('.');
   assert.equal(JSON.parse(Buffer.from(head,'base64url')).alg,'RS256');
   assert.equal(verify('RSA-SHA256',Buffer.from(head+'.'+payload),publicKey,Buffer.from(sig,'base64url')),true);
   const claim=JSON.parse(Buffer.from(payload,'base64url'));
   assert.equal(claim.iss,env.FIREBASE_CLIENT_EMAIL);assert.equal(claim.aud,'https://oauth2.googleapis.com/token');assert.equal(claim.exp-claim.iat,300);
   return Response.json({access_token:'synthetic-token',expires_in:3600,token_type:'Bearer'});
  }
  assert.equal(url.hostname,'storage.googleapis.com');assert.equal(init.headers.Authorization,'Bearer synthetic-token');
  if(init.method==='POST'){
   const name=url.searchParams.get('name');assert.equal(url.searchParams.get('ifGenerationMatch'),'0');assert.ok(name.startsWith('inventory/'));
   if(objects.has(name))return new Response(null,{status:412});
   objects.set(name,Buffer.from(init.body));return Response.json({});
  }
  const name=decodeURIComponent(url.pathname.split('/').at(-1));
  if(init.method==='DELETE'){const existed=objects.delete(name);return new Response(null,{status:existed?204:404});}
  const bytes=objects.get(name);return bytes?new Response(bytes):new Response(null,{status:404});
 });
 const ref=store.newRef();await store.ready();await store.write(ref,data);
 await assert.rejects(store.write(ref,Buffer.from('overwrite')),unavailable);
 assert.deepEqual(await store.read(ref,data.length,hash),data);
 await assert.rejects(store.read(ref,data.length,Buffer.alloc(32)),unavailable);
 await assert.rejects(store.read(ref,data.length-1,hash),unavailable);
 await assert.rejects(store.read('../outside',data.length,hash),unavailable);
 await store.remove(ref);await store.remove(ref);await assert.rejects(store.read(ref,data.length,hash),unavailable);
 assert.equal(calls.filter(([url])=>url.hostname==='oauth2.googleapis.com').length,1);
});
test('configuration and provider denial fail closed without public or local fallback',async()=>{
 let calls=0;
 const missing=new FirebaseInventoryImages({},async()=>{calls++;throw Error('must not fetch');});
 await assert.rejects(missing.ready(),unavailable);await assert.rejects(missing.write(missing.newRef(),data),unavailable);assert.equal(calls,0);
 const denied=new FirebaseInventoryImages(env,async()=>new Response('private provider details',{status:403}));
 await assert.rejects(denied.write(denied.newRef(),data),e=>unavailable(e)&&!e.message.includes('provider details'));
});
test('concurrent requests share a single token refresh',async()=>{
 let tokens=0;
 const store=new FirebaseInventoryImages(env,async(input)=>{
  if(new URL(input).hostname==='oauth2.googleapis.com'){tokens++;return Response.json({access_token:'synthetic-token',expires_in:3600,token_type:'Bearer'});}
  return new Response(null,{status:200});
 });
 await Promise.all(Array.from({length:4},()=>store.write(store.newRef(),data)));
 assert.equal(tokens,1);
});
