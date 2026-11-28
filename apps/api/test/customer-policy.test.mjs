import test from 'node:test';
import assert from 'node:assert/strict';
import {CUSTOMER_ACTION as A,minimalCustomer,createdCustomer,operationConfirmation,customerCreateConfirmation} from '../src/modules/customers/customer-policy.ts';
const row={id:'10000000-0000-4000-8000-000000000003',name:'Synthetic customer',mobile_e164:'+916000000001',address:'Synthetic address',version:'9007199254740993',walletBalance:1,invoiceHistory:['private']};
test('minimal customer projects only id name and masked mobile',()=>{
 assert.deepEqual(minimalCustomer(row),{id:row.id,name:row.name,mobileDisplay:'+91 ••••••0001'});
});
test('create-only and lookup-only projections never leak address or full mobile',()=>{
 for(const actions of [[A.create],[A.lookup],[A.create,A.lookup],[]])assert.deepEqual(createdCustomer(row,actions),minimalCustomer(row));
});
test('authorized view result contains approved profile fields, no history, and exact version',()=>{
 assert.deepEqual(createdCustomer(row,[A.create,A.view]),{...minimalCustomer(row),mobile:row.mobile_e164,address:row.address,version:row.version,allowedActions:[A.view]});
});
test('operation receipt preserves original exact int64 revision, not a later current version',()=>{
 assert.deepEqual(operationConfirmation({result_ref:row.id,result_version:row.version}),{state:'CONFIRMED',resultRef:row.id,resultVersion:row.version});
});
test('same-key replay cannot disclose later profile fields',()=>{
 const receipt={result_ref:row.id,result_version:'1'};
 assert.deepEqual(customerCreateConfirmation(receipt,{...row,version:'1'},[A.create]),{state:'CONFIRMED',resultRef:row.id,resultVersion:'1',customer:minimalCustomer(row)});
 assert.deepEqual(customerCreateConfirmation(receipt,{...row,version:'2',mobile_e164:'+916000000002'},[A.create]),{state:'CONFIRMED',resultRef:row.id,resultVersion:'1',customer:null});
});
