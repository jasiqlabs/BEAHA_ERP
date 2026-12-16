import test from 'node:test';
import assert from 'node:assert/strict';
import {CUSTOMER_ACTION as A,minimalCustomer,directoryCustomer,createdCustomer,operationConfirmation,customerCreateConfirmation} from '../src/modules/customers/customer-policy.ts';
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

test('specific-record projection never grants directory or unrelated detail fields',async()=>{
 const {customerDetail,CUSTOMER_ACTION:A}=await import('../src/modules/customers/customer-policy.ts');
 const r={id:'10000000-0000-4000-8000-000000000001',name:'Test',mobile_e164:'+916000000001',address:'Synthetic address',version:'2'};
 assert.equal(customerDetail(r,[A.lookup,A.create]),null);
 const edit=customerDetail(r,[A.edit]);assert.deepEqual(edit.allowedActions,[A.edit]);assert.equal(edit.address,r.address);assert.equal(Object.hasOwn(edit,'mobile'),false);
 const correction=customerDetail(r,[A.correct]);assert.deepEqual(correction.allowedActions,[A.correct]);assert.equal(correction.mobile,r.mobile_e164);assert.equal(Object.hasOwn(correction,'address'),false);
 const view=customerDetail(r,[A.view]);assert.deepEqual(view.allowedActions,[A.view]);assert.equal(view.mobile,r.mobile_e164);assert.equal(view.address,r.address);
 assert.equal(Object.hasOwn(view,'history'),false);assert.equal(Object.hasOwn(view,'walletBalance'),false);
});

test('directory projection contains only the authorized list fields, with ISO creation date',()=>{
 const created_at=new Date('2026-12-16T03:30:00.000Z');
 assert.deepEqual(directoryCustomer({...row,created_at}),{...minimalCustomer(row),address:row.address,createdAt:created_at.toISOString()});
 assert.deepEqual(directoryCustomer({...row,address:null,created_at}),{...minimalCustomer(row),address:null,createdAt:created_at.toISOString()});
 assert.equal(Object.hasOwn(minimalCustomer({...row,created_at}),'createdAt'),false);
 assert.equal(Object.hasOwn(createdCustomer({...row,created_at},[A.create]),'createdAt'),false);
});
