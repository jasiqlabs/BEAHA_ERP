import test from 'node:test';
import assert from 'node:assert/strict';
import {canonicalSaleOperationSource,saleOperationPayload} from '../src/modules/sales/sales-operation-source.ts';
const id=n=>'10000000-0000-4000-8000-'+String(n).padStart(12,'0');
const input={branchId:id(1),customerId:id(2)},key=id(3),source={kind:'ESTIMATE',estimateId:id(4),expectedVersion:'2'};
test('BE15 source binding distinguishes estimate revision and identity from ordinary and finance operations',()=>{
 assert.deepEqual(saleOperationPayload(input,key),{input,requestKey:key});
 const finance={kind:'FINANCE_DO',evidenceId:id(5)};assert.deepEqual(saleOperationPayload(input,key,finance),{input,requestKey:key,source:finance});
 const bound=saleOperationPayload(input,key,source);assert.deepEqual(bound,{input,requestKey:key,source});
 for(const other of [undefined,finance,{...source,estimateId:id(6)},{...source,expectedVersion:'3'}])assert.notDeepEqual(saleOperationPayload(input,key,other),bound);
});
test('BE15 estimate source is strict, version bounded, and cannot include finance evidence',()=>{
 for(const patch of [{expectedVersion:'0'},{expectedVersion:'01'},{expectedVersion:2},{expectedVersion:'9223372036854775808'},{estimateId:'invalid'},{evidenceId:id(5)},{kind:'OTHER'}])assert.throws(()=>canonicalSaleOperationSource({...source,...patch}));
 assert.deepEqual(canonicalSaleOperationSource({...source,expectedVersion:'9223372036854775807'}),{...source,expectedVersion:'9223372036854775807'});
});
