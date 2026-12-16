import test from 'node:test';
import assert from 'node:assert/strict';
import {customerMonthBounds,customerDirectoryPage} from '../src/modules/customers/customer-directory-store.ts';
import {parseCustomerDirectory} from '../src/modules/customers/customer-input.ts';
const branch='11111111-1111-4111-8111-111111111111',user='22222222-2222-4222-8222-222222222222';
const key=Buffer.alloc(32,1),actor=actions=>({user:{id:user},policyVersion:'1',actions});
const input=(fields={})=>parseCustomerDirectory({locationId:branch,includeSummary:'true',...fields});
function fixture(counts,rows=[]){
 const calls=[];
 const make=()=>{const q={};for(const method of ['where','whereRaw','whereNull','whereNotNull','leftJoin','select','orderByRaw','orderBy','limit'])q[method]=(...args)=>{calls.push([method,...args]);return q;};
 q.clone=()=>{calls.push(['clone']);return make();};q.first=async()=>counts;q.then=(resolve,reject)=>Promise.resolve(rows).then(resolve,reject);return q;};
 const tx=(table)=>{calls.push(['table',table]);return make();};tx.raw=(sql,bindings)=>({sql,bindings});return {tx,calls};
}
test('IST month boundaries are exact at rollover',()=>{
 assert.deepEqual(customerMonthBounds(new Date('2026-12-31T18:30:00Z')),{previous:'2026-11-30T18:30:00.000Z',current:'2026-12-31T18:30:00.000Z',next:'2027-01-31T18:30:00.000Z'});
});
test('directory counts all matching records before cursor and omits unauthorized financial counts',async()=>{
 const f=fixture({total:'41',new_this_month:'6'});
 const r=await customerDirectoryPage(f.tx,actor(['customers.view']),branch,input(),key);
 assert.deepEqual(r,{items:[],nextCursor:null,summary:{total:41,newThisMonth:6}});
 assert.ok(f.calls.findIndex(x=>x[0]==='clone')<f.calls.findIndex(x=>x[0]==='limit'));
 assert.ok(!f.calls.some(x=>x[0]==='leftJoin'));
});
test('financial facets require their specific permission and fail before executing a query',async()=>{
 for(const fields of [{purchaseActivity:'purchased'},{storeCredit:'positive'}]){
  const f=fixture({});await assert.rejects(()=>customerDirectoryPage(f.tx,actor(['customers.view']),branch,input(fields),key));assert.deepEqual(f.calls,[]);
 }
});
test('authorized facets use set membership, same query filters and optional numeric counts',async()=>{
 const f=fixture({total:'3',new_this_month:'1',purchasing:'3',credit:'0'});
 const calls=[],sources={purchasing:(tx,a)=>({as:name=>{calls.push(name);return name;}}),credit:async(tx,a,b)=>{assert.equal(b,branch);return {ids:{as:name=>{calls.push(name);return name;}}};}};
 const r=await customerDirectoryPage(f.tx,actor(['customers.view','sales.history.view','customers.lookup','wallet.balance_view']),branch,input({purchaseActivity:'purchased',storeCredit:'none'}),key,sources);
 assert.deepEqual(r.summary,{total:3,newThisMonth:1,purchasingCustomers:3,storeCreditCustomers:0});
 assert.deepEqual(calls,['purchase_match','credit_match']);
 assert.ok(f.calls.some(x=>x[0]==='whereNotNull'&&x[1]==='purchase_match.customer_id'));
 assert.ok(f.calls.some(x=>x[0]==='whereNull'&&x[1]==='credit_match.customer_id'));
});
test('invalid or inconsistent aggregate counts fail instead of displaying false totals',async()=>{
 for(const counts of [{total:'9007199254740992',new_this_month:'0'},{total:'2',new_this_month:'3'}]){
  const f=fixture(counts);await assert.rejects(()=>customerDirectoryPage(f.tx,actor(['customers.view']),branch,input(),key));
 }
});
test('partial directory search matches escaped name substrings and mobile digits',async()=>{
 const f=fixture({total:'1',new_this_month:'0'});
 await customerDirectoryPage(f.tx,actor(['customers.view']),branch,input({search:'7999'}),key);
 assert.ok(f.calls.some(x=>x[0]==='whereRaw'&&x[1].includes('c.mobile_e164 LIKE ?')&&x[2][0]==='%7999%'&&x[2][1]==='%7999%'));
 const g=fixture({total:'1',new_this_month:'0'});
 await customerDirectoryPage(g.tx,actor(['customers.view']),branch,input({search:'A%_!'}),key);
 assert.ok(g.calls.some(x=>x[0]==='whereRaw'&&!x[1].includes('mobile_e164')&&x[2][0]==='%A!%!_!!%'));
});
