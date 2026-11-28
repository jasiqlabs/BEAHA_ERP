import test from 'node:test';
import assert from 'node:assert/strict';
import {admitCustomerLookup} from '../src/modules/customers/customer-lookup-rate.ts';
const actor='10000000-0000-4000-8000-000000000001';
function fixture(allowed){
 const calls=[];
 return {calls,tx:{raw:async(sql,args)=>{calls.push({sql,args});return {rows:allowed[calls.length-1]?[{count:1}]:[]};}}};
}
test('admission uses fixed actor cap then configured source cap in stable lock order',async()=>{
 const f=fixture([true,true]);assert.equal(await admitCustomerLookup(f.tx,actor,'abcd',600),true);
 assert.deepEqual(f.calls.map(x=>x.args),[['ACTOR',actor,60],['SOURCE','abcd',600]]);
 for(const call of f.calls){assert.ok(call.sql.includes('ON CONFLICT(scope_kind,scope_key) DO UPDATE'));assert.ok(call.sql.includes('RETURNING count'));}
});
test('actor denial never acquires source counter',async()=>{
 const f=fixture([false,true]);assert.equal(await admitCustomerLookup(f.tx,actor,'abcd',600),false);
 assert.equal(f.calls.length,1);
});
test('source denial returns false rather than throwing and undoing actor usage',async()=>{
 const f=fixture([true,false]);assert.equal(await admitCustomerLookup(f.tx,actor,'abcd',600),false);
 assert.equal(f.calls.length,2);
});
