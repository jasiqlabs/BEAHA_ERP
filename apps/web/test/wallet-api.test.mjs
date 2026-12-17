import test from 'node:test';
import assert from 'node:assert/strict';
import {creditReceipt,inrMinor,inrText,illustrativeBalance,historyPage,directoryPage,walletApi} from '../src/modules/wallet/wallet-api.ts';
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

import {walletLookupKind,walletScopeAccess} from '../src/modules/wallet/wallet-ui-policy.ts';
test('single wallet picker never broadens a partial numeric lookup or ungranted name search',()=>{
 assert.equal(walletLookupKind('Rahul',true,false),'name');
 assert.equal(walletLookupKind('Rahul',false,false),'none');
 for(const q of ['', '  ', '9876','+91 9876','999999999','123-45'])assert.equal(walletLookupKind(q,true,false),'none');
 for(const canName of [true,false])assert.equal(walletLookupKind('9876543210',canName,true),'mobile');
});
test('wallet workspace projects only separate authorized capabilities; credit is retail-branch only',()=>{
 const active={type:'BRANCH',active:true}, lookup='customers.lookup',ctx='locations.context',credit='wallet.credit',balance='wallet.balance_view',history='wallet.history_view';
 assert.deepEqual(walletScopeAccess([lookup,ctx,credit],active),{balance:false,history:false,credit:true});
 assert.deepEqual(walletScopeAccess([lookup,balance],active),{balance:true,history:false,credit:false});
 assert.deepEqual(walletScopeAccess([lookup,history],active),{balance:false,history:true,credit:false});
 assert.deepEqual(walletScopeAccess([ctx,credit,balance,history],active),{balance:false,history:false,credit:false});
 for(const location of [{type:'WAREHOUSE',active:true},{type:'BRANCH',active:false}])assert.equal(walletScopeAccess([lookup,ctx,credit],location).credit,false);
 assert.equal(walletScopeAccess([lookup,credit],active).credit,false);
 assert.deepEqual(walletScopeAccess([lookup,ctx,credit,balance,history],active),{balance:true,history:true,credit:true});
});
test('manual credit sends exact paise and CSRF; confirmed-only receipt, recovery cannot expose balance',async()=>{
 const old=globalThis.fetch;const key='00000000-0000-4000-8000-000000000003';
 try{
  globalThis.fetch=async(url,init)=>{assert.equal(url,'/api/v1/wallet/customers/'+ref+'/credit');assert.equal(init.method,'POST');assert.equal(new Headers(init.headers).get('X-CSRF-Token'),'csrf-test');assert.deepEqual(JSON.parse(init.body),{locationId:branch,amountMinor:'10000',requestKey:key});return Response.json(receipt);};
  assert.deepEqual(await walletApi.credit(ref,{locationId:branch,amountMinor:'10000',requestKey:key},'csrf-test',false),receipt);
  globalThis.fetch=async(url,init)=>{assert.equal(url,'/api/v1/wallet/operations/'+key+'?action=wallet.credit');assert.equal(init.method,undefined);return Response.json(receipt);};
  assert.deepEqual(await walletApi.operation(key,'wallet.credit',false),receipt);
  globalThis.fetch=async()=>Response.json({...receipt,currentBalance:{balanceMinor:'10000',version:'1'}});
  await assert.rejects(walletApi.operation(key,'wallet.credit',false));
 }finally{globalThis.fetch=old;}
});
test('ledger pagination carries selected multiple branches and dates, all scope omits location filter',async()=>{
 const second='00000000-0000-4000-8000-000000000004',cursor='page_2',filters={locationIds:branch+','+second,from:'2026-12-01',to:'2026-12-17'},old=globalThis.fetch;
 try{
  globalThis.fetch=async(url,init)=>{const p=new URL(url,'https://fixture.invalid').searchParams;assert.equal(p.get('locationIds'),filters.locationIds);assert.equal(p.get('from'),filters.from);assert.equal(p.get('to'),filters.to);assert.equal(p.get('cursor'),cursor);assert.equal(p.get('limit'),'25');return Response.json({items:[],netMinor:'10000',nextCursor:null});};
  assert.deepEqual(await walletApi.history(ref,filters,cursor),{items:[],netMinor:'10000',nextCursor:null});
  globalThis.fetch=async(url)=>{const p=new URL(url,'https://fixture.invalid').searchParams;assert.equal(p.has('locationIds'),false);assert.equal(p.has('cursor'),false);return Response.json(history);};
  assert.deepEqual(await walletApi.history(ref,{},null),history);
 }finally{globalThis.fetch=old;}
});

const directoryCustomer={id:branch,name:'Test customer',mobileDisplay:'+91 ••••••1234'};
const directoryEntry={...entry,customer:directoryCustomer,actorDisplay:'Test operator'};
const creditDirectory={creditMinor:entry.amountMinor,debitMinor:'0',netMinor:entry.amountMinor,creditCount:'1',customerCount:'1',items:[directoryEntry],nextCursor:null};
test('directory preserves exact totals and masked identity, rejects unrelated private projections',()=>{
 assert.deepEqual(directoryPage(creditDirectory),creditDirectory);
 for(const bad of [
  {...creditDirectory,currentBalance:'0'},
  {...creditDirectory,netMinor:'0'},
  {...creditDirectory,creditCount:'0'},
  {...creditDirectory,customerCount:'2'},
  {...creditDirectory,creditMinor:'1',netMinor:'1'},
  {...creditDirectory,items:[directoryEntry,directoryEntry]},
  {...creditDirectory,items:[{...directoryEntry,actorId:ref}]},
  {...creditDirectory,items:[{...directoryEntry,actorDisplay:ref}]},
  {...creditDirectory,items:[{...directoryEntry,balanceAfterMinor:'1'}]},
  {...creditDirectory,items:[{...directoryEntry,customer:{...directoryCustomer,mobile:'9876543210'}}]},
  {...creditDirectory,items:[{...directoryEntry,customer:{...directoryCustomer,mobileDisplay:'+919876543210'}}]},
  {...creditDirectory,nextCursor:'invalid cursor'}
 ])assert.throws(()=>directoryPage(bad));
 assert.throws(()=>directoryPage(creditDirectory,{customerId:ref}));
 assert.throws(()=>directoryPage(creditDirectory,{source:'RETURN_CREDIT'}));
 assert.throws(()=>directoryPage(creditDirectory,{direction:'DEBIT'}));
});
test('customer history aggregates all movements, including empty cursor pages and exact signed values',()=>{
 const debit={...directoryEntry,entryRef:'00000000-0000-4000-8000-000000000009',direction:'DEBIT',sourceLabel:'Sale debit',amountMinor:'9007199254740994'};
 const mixed={...creditDirectory,debitMinor:debit.amountMinor,netMinor:'-1',items:[debit,directoryEntry]};
 assert.deepEqual(directoryPage(mixed,{customerId:branch,direction:'ALL'}),mixed);
 assert.deepEqual(directoryPage({...mixed,items:[]},{customerId:branch,direction:'ALL'}),{...mixed,items:[]});
 assert.throws(()=>directoryPage(mixed));
 assert.equal(inrText(mixed.netMinor),'−₹0.01');
});
test('directory GET sends bounded filters and cursor without financial writes',async()=>{
 const old=globalThis.fetch;
 try{
  globalThis.fetch=async(url,init)=>{const u=new URL(url,'https://fixture.invalid');assert.equal(u.pathname,'/api/v1/wallet/credit-directory');assert.equal(u.searchParams.get('customerId'),branch);assert.equal(u.searchParams.get('locationIds'),branch);assert.equal(u.searchParams.get('from'),'2026-12-01');assert.equal(u.searchParams.get('to'),'2026-12-17');assert.equal(u.searchParams.get('source'),'MANUAL_CREDIT');assert.equal(u.searchParams.get('direction'),'CREDIT');assert.equal(u.searchParams.get('cursor'),'page_2');assert.equal(u.searchParams.get('limit'),'25');assert.equal(init.method,undefined);return Response.json(creditDirectory);};
  assert.deepEqual(await walletApi.directory({customerId:branch,locationIds:branch,from:'2026-12-01',to:'2026-12-17',source:'MANUAL_CREDIT',direction:'CREDIT'},'page_2'),creditDirectory);
 }finally{globalThis.fetch=old;}
});
