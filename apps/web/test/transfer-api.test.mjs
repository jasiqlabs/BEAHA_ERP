import test from 'node:test';
import assert from 'node:assert/strict';
import {T,baseQuantity,quantityText,transferSummary,transferDetail,transferReceipt,transferApi} from '../src/modules/stock-transfers/transfer-api.ts';
import {RequestFault} from '../src/shared/api.ts';
const ref=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const now='2026-11-28T10:00:00.000Z';
const summary={id:ref(1),numberDisplay:'STN-42',sourceId:ref(2),sourceName:'Warehouse A',sourceType:'WAREHOUSE',destinationId:ref(3),destinationName:'Branch B',destinationType:'BRANCH',state:'DRAFT',version:'1',createdAt:now,dispatchAt:null,receiveAt:null,allowedActions:[T.view,T.edit,T.dispatch]};
const unit={unitRef:ref(9),serialDisplay:'TEST-001',imeis:['123456789012345','123456789012346']};
const line={lineId:ref(4),skuId:ref(5),unitId:ref(6),productName:'Example phone',unitLabel:'Piece',qty:'1',baseQty:'1',numerator:'1',denominator:'1',serialized:true,units:[unit]};
const receipt={state:'CONFIRMED',resultRef:ref(1),resultVersion:'2',numberDisplay:'STN-42',originalState:'IN_TRANSIT',confirmedAt:now,currentState:'IN_TRANSIT',currentVersion:'2'};
const invalid=fn=>assert.throws(fn,e=>e instanceof RequestFault&&e.status===0&&e.details.code==='INVALID_RESPONSE');
test('exact quantity conversion rejects precision loss and overflow',()=>{
 assert.equal(baseQuantity('2.5','12','1'),30000000n);
 assert.equal(quantityText(30000000n),'30');
 assert.equal(baseQuantity('0.000001','1','3'),null);
 assert.equal(baseQuantity('999999999999.999999','2','1'),null);
 for(const qty of ['0','-1','1e2','1.0000001','NaN'])assert.equal(baseQuantity(qty,'1','1'),null);
});
test('summary rejects same endpoint, invalid type, malformed revision and mismatched state',()=>{
 assert.equal(transferSummary(summary).numberDisplay,'STN-42');
 for(const x of [{destinationType:'STORE'},{destinationId:summary.sourceId},{version:'0'},{state:'IN_TRANSIT'},{allowedActions:[T.dispatch]}])invalid(()=>transferSummary({...summary,...x}));
 assert.deepEqual(transferSummary({...summary,state:'IN_TRANSIT',dispatchAt:now}).allowedActions,[T.view]);
});
test('physical units are unique across lines and match exact base quantity',()=>{
 assert.equal(transferDetail({...summary,lines:[line]}).lines[0].units.length,1);
 for(const lines of [[{...line,baseQty:'2'}],[{...line,units:[unit,unit]}],[line,{...line,lineId:ref(7)}],[{...line,serialized:false}],[{...line,units:[{...unit,imeis:['invalid']}]}]])invalid(()=>transferDetail({...summary,lines}));
});
test('operation separates original dispatch and current state',()=>{
 assert.equal(transferReceipt({...receipt,currentState:'RECEIVED',currentVersion:'3'},T.dispatch,summary.id).originalState,'IN_TRANSIT');
 for(const v of [{resultRef:ref(8)},{currentVersion:'1'},{originalState:'DRAFT'},{currentState:'DRAFT'},{state:'UNKNOWN'}])invalid(()=>transferReceipt({...receipt,...v},T.dispatch,summary.id));
});
test('view-only directory options use bounded scoped read',async()=>{
 const old=globalThis.fetch;
 try{globalThis.fetch=async(url,init)=>{assert.equal(url,'/api/v1/stock-transfers/options?action=stock_transfers.view&search=Branch&limit=25');assert.equal(init.method,undefined);assert.equal(init.credentials,'same-origin');return Response.json({items:[{id:summary.destinationId,name:'Branch B',type:'BRANCH'}],nextCursor:null});};assert.equal((await transferApi.locations(T.view,'Branch',null)).items[0].name,'Branch B');}finally{globalThis.fetch=old;}
});
test('dispatch preserves key, expected revision, CSRF and original action lookup',async()=>{
 const old=globalThis.fetch,key=ref(10),calls=[];
 try{globalThis.fetch=async(url,init)=>{calls.push({url,init});return Response.json(receipt);};await transferApi.dispatch(summary.id,{expectedVersion:'1',requestKey:key},'synthetic-csrf');await transferApi.operation(key,T.dispatch,summary.id);assert.equal(calls[0].url,'/api/v1/stock-transfers/'+summary.id+'/dispatch');assert.equal(calls[0].init.method,'POST');assert.equal(calls[0].init.headers.get('X-CSRF-Token'),'synthetic-csrf');assert.deepEqual(JSON.parse(calls[0].init.body),{expectedVersion:'1',requestKey:key});assert.equal(calls[1].url,'/api/v1/stock-transfers/operations/'+key+'?action=stock_transfers.dispatch');}finally{globalThis.fetch=old;}
});
test('scope denial and network failure never become confirmed',async()=>{
 const old=globalThis.fetch,key=ref(10);
 try{globalThis.fetch=async()=>Response.json({error:{code:'ACCESS_DENIED',message:'Transfer unavailable.'}},{status:403});await assert.rejects(transferApi.detail(summary.id),e=>e.status===403);globalThis.fetch=async()=>{throw new Error('offline');};await assert.rejects(transferApi.dispatch(summary.id,{expectedVersion:'1',requestKey:key},'synthetic-csrf'),e=>e.status===0&&e.details.code==='NETWORK');}finally{globalThis.fetch=old;}
});
test('bounded list rejects duplicate or excessive entries',async()=>{
 const old=globalThis.fetch;
 try{for(const items of [[summary,summary],Array.from({length:26},(_,i)=>({...summary,id:ref(100+i)}))]){globalThis.fetch=async()=>Response.json({items,nextCursor:null});await assert.rejects(transferApi.list({},null),e=>e.status===0&&e.details.code==='INVALID_RESPONSE');}}finally{globalThis.fetch=old;}
});

test('transfer history is a bounded read-only event projection; unexpected fields and invalid cursor fail closed',async()=>{
 const old=globalThis.fetch,row={at:now,actorDisplay:'Operator',actionLabel:'Dispatched',summary:'Stock dispatched from Warehouse A'},p={items:[row],nextCursor:null};
 try{
  globalThis.fetch=async(url,init)=>{assert.equal(url,'/api/v1/stock-transfers/'+summary.id+'/history?limit=25');assert.equal(init.method,undefined);return Response.json(p);};
  assert.deepEqual(await transferApi.history(summary.id,null),p);
  for(const bad of [{...p,otherBranchCount:3},{...p,nextCursor:'invalid cursor'},{...p,items:[{...row,actorId:ref(11)}]},{...p,items:[{...row,actionLabel:'Invented action'}]}]){
   globalThis.fetch=async()=>Response.json(bad);await assert.rejects(transferApi.history(summary.id,null));
  }
 }finally{globalThis.fetch=old;}
});

// BW02: same owner DTO/state machine for all four distinct location combinations.
test('warehouse-to-warehouse summaries retain full lifecycle and independent leg actions',()=>{
 const draft={...summary,destinationType:'WAREHOUSE',destinationName:'Warehouse B'};
 assert.equal(transferSummary(draft).destinationType,'WAREHOUSE');
 const transit={...draft,state:'IN_TRANSIT',dispatchAt:now,allowedActions:[T.view,T.receive]};
 assert.deepEqual(transferSummary(transit).allowedActions,[T.view,T.receive]);
 const received={...transit,state:'RECEIVED',receiveAt:now,allowedActions:[T.view,T.history]};
 assert.equal(transferSummary(received).state,'RECEIVED');
 invalid(()=>transferSummary({...draft,destinationId:draft.sourceId}));
});
