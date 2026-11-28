import test from 'node:test';
import assert from 'node:assert/strict';
import {creditReceipt,inrMinor,inrText,illustrativeBalance,historyPage,walletApi} from '../src/modules/wallet/wallet-api.ts';
const ref='00000000-0000-4000-8000-000000000001',branch='00000000-0000-4000-8000-000000000002',receipt={confirmed:true,entryRef:ref,amountMinor:'10000'};
test('exact INR conversion and supported bigint bounds',()=>{
 for(const invalid of ['0','0.00','-1','+1','1.001','1e3','01','1.',' 1','1 ','92233720368547758.08'])assert.equal(inrMinor(invalid),null);
 assert.equal(inrMinor('0.01'),'1');assert.equal(inrMinor('100.10'),'10010');assert.equal(inrMinor('92233720368547758.07'),'9223372036854775807');
 assert.equal(inrText('10010'),'₹100.10');assert.equal(illustrativeBalance('10000','1'),'10001');assert.equal(illustrativeBalance('9223372036854775807','1'),null);
});
test('credit-only confirmation cannot carry any balance, history or extra projection',()=>{
 assert.deepEqual(creditReceipt(receipt,false,'10000'),receipt);
 for(const invalid of [{...receipt,currentBalance:{balanceMinor:'10000',version:'2'}},{...receipt,balanceMinor:'10000'},{...receipt,history:[]},{...receipt,confirmed:false},{...receipt,amountMinor:'0'},{...receipt,entryRef:'bad'}])assert.throws(()=>creditReceipt(invalid,false));
 assert.throws(()=>creditReceipt(receipt,false,'1'));
});
test('current balance is separate, exact and validated',()=>{
 const good={...receipt,currentBalance:{balanceMinor:'15000',version:'3'}};
 assert.deepEqual(creditReceipt(good,true),good);
 for(const bad of [{balanceMinor:'1',version:'0'},{balanceMinor:'9223372036854775808',version:'3'},{balanceMinor:'1e3',version:'2'},{balanceMinor:'10000',version:'2',balanceAfter:'1'}])assert.throws(()=>creditReceipt({...receipt,currentBalance:bad},true));
});
test('real adapter validates the requested customer and minimal response',async()=>{
 const original=globalThis.fetch;
 try{
  let body={customerId:ref,balanceMinor:'0',version:'0'};
  globalThis.fetch=async(url,options)=>{assert.equal(url,'/api/v1/wallet/customers/'+ref+'/balance?locationId='+branch);assert.equal(options.credentials,'same-origin');return new Response(JSON.stringify(body),{status:200});};
  assert.deepEqual(await walletApi.balance(ref,branch),body);
  body={...body,customerId:branch};await assert.rejects(walletApi.balance(ref,branch));
  body={customerId:ref,balanceMinor:'0',version:'0',entries:[]};await assert.rejects(walletApi.balance(ref,branch));
 }finally{globalThis.fetch=original;}
});

const entry={entryRef:ref,direction:'CREDIT',amountMinor:'9007199254740993',locationName:'Branch A',sourceLabel:'Manual credit',referenceDisplay:null,at:'2026-11-28T03:30:00.000Z'};
const history={netMinor:'9007199254740993',items:[entry],nextCursor:null};
test('history exact amounts and projection; rejects running balance, duplicates and mismatched source',()=>{assert.deepEqual(historyPage(history),history);assert.equal(inrText('-105'),'−₹1.05');for(const x of [{...history,balanceMinor:'0'},{...history,items:[{...entry,balanceAfterMinor:'1'}]},{...history,items:[entry,entry]},{...history,items:[{...entry,sourceLabel:'Sale debit'}]},{...history,items:[{...entry,amountMinor:9007199254740993}]}])assert.throws(()=>historyPage(x));});
test('history filter transport is scoped, bounded and read only',async()=>{const old=globalThis.fetch;try{globalThis.fetch=async(url,init)=>{assert.equal(url,'/api/v1/wallet/customers/'+ref+'/entries?locationIds='+branch+'&from=2026-11-01&to=2026-11-28&limit=25');assert.equal(init.method,undefined);return Response.json(history);};assert.equal((await walletApi.history(ref,{locationIds:branch,from:'2026-11-01',to:'2026-11-28'},null)).netMinor,history.netMinor);}finally{globalThis.fetch=old;}});

test('history branch selector rejects unrelated projections, duplicate ids and malformed cursor',async()=>{
 const old=globalThis.fetch;
 try{
  const opt={id:branch,name:'Branch A'},p={items:[opt],nextCursor:null};
  globalThis.fetch=async()=>Response.json(p);assert.deepEqual(await walletApi.historyBranches('',null),p);
  for(const bad of [{...p,globalBalance:'1'},{...p,items:[{...opt,locationType:'WAREHOUSE'}]},{...p,items:[opt,opt]},{...p,nextCursor:'not a cursor'}]){
   globalThis.fetch=async()=>Response.json(bad);await assert.rejects(walletApi.historyBranches('',null));
  }
 }finally{globalThis.fetch=old;}
});
