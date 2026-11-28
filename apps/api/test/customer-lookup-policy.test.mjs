import test from 'node:test';
import assert from 'node:assert/strict';
import {canonicalCustomerSource,customerSourceBucket,sourceLimit,lookupWait,ACTOR_LOOKUP_LIMIT} from '../src/modules/customers/customer-lookup-policy.ts';
const key=Buffer.alloc(32,7);
test('source canonicalization collapses equivalent IPv6 and mapped IPv4',()=>{
 assert.equal(canonicalCustomerSource('192.0.2.1'),'192.0.2.1');
 assert.equal(canonicalCustomerSource('::ffff:192.0.2.1'),'192.0.2.1');
 assert.equal(canonicalCustomerSource('2001:0db8:0000:0000:0000:0000:0000:0001'),'2001:db8::1');
 assert.equal(customerSourceBucket(key,'192.0.2.1'),customerSourceBucket(key,'::ffff:192.0.2.1'));
 assert.match(customerSourceBucket(key,'2001:db8::1'),/^[0-9a-f]{4}$/);
});
test('invalid or forwarded-list sources fail closed without leaking address',()=>{
 for(const value of [undefined,[],{},'192.0.2.1,192.0.2.2','unknown','192.0.2.1:8080'])assert.throws(()=>canonicalCustomerSource(value),e=>e.status===503&&e.safe.code==='CUSTOMER_LOOKUP_UNAVAILABLE');
});
test('source cap configuration is strictly bounded, actor cap fixed',()=>{
 assert.equal(ACTOR_LOOKUP_LIMIT,60);assert.equal(sourceLimit(undefined),600);
 assert.equal(sourceLimit('60'),60);assert.equal(sourceLimit('6000'),6000);
 for(const v of ['59','6001','0','060','60.0',' 60',600,null,'1e3'])assert.throws(()=>sourceLimit(v),e=>e.status===503);
});
test('rate response contains only safe retry guidance',()=>{
 const e=lookupWait();assert.equal(e.status,429);assert.deepEqual(e.safe,{code:'CUSTOMER_LOOKUP_LIMIT',message:'Too many customer lookups. Wait before trying again.',retryAfterSeconds:60});
});
