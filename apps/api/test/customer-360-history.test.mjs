import test from 'node:test';
import assert from 'node:assert/strict';
import {SalesHistoryStore} from '../src/modules/sales/sales-history-store.ts';
import {historicalSaleIdentifiers} from '../src/modules/inventory/public.ts';
const ref=n=>'10000000-0000-4000-8000-'+String(n).padStart(12,'0');
const zero='00000000-0000-0000-0000-000000000000';
const env={IDENTITY_CURSOR_HMAC_KEY:'a'.repeat(64),IDENTITY_OPERATION_HMAC_KEY:'b'.repeat(64)};
const req={token:'synthetic'};
const actions=['customers.view','sales.history.view','sales.invoice.view'];
const row={sale_id:ref(2),invoice_display:'QA/100',branch_name:'QA original branch',line_id:ref(3),entered_qty:'2.000000',unit_id:null,unit_sort:zero,business_date:'2026-12-16',product_label:'QA accessory',unit_label:'Piece',serialized:'false'};
function fixture(script,grants=actions){
 const calls=[],actor={user:{id:ref(1)},role:{protected:false},policyVersion:'1',actions:grants};
 function tx(table){const q={};
  for(const method of ['where','whereIn','whereRaw','select','orderBy','orderByRaw','limit','as','join','leftJoin'])q[method]=(...args)=>{calls.push({table,method,args});return q;};
  q.first=async()=>{calls.push({table,method:'first',args:[]});return script[table];};
  q.then=(resolve,reject)=>Promise.resolve().then(()=>{calls.push({table,method:'rows',args:[]});return script[table]??[];}).then(resolve,reject);
  return q;
 }
 tx.raw=(sql,args=[])=>({sql,args});
 const auth={async authorize(token,options,work){assert.equal(token,req.token);calls.push({table:'auth',method:'authorize',args:options.actions});if(options.actions.some(k=>!grants.includes(k)))throw Error('Denied');return work(tx,actor);}};
 return {store:new SalesHistoryStore(auth,env),tx,actor,calls};
}
test('customer sales aggregate uses exact committed customer, scoped branch predicate, and precise billed totals',async()=>{
 const f=fixture({'sales_document as s':{invoice_count:'2',total_minor:'9007199254740993123',last_date:'2026-12-16'}});
 assert.deepEqual(await f.store.customerSummary(req,ref(9)),{invoiceCount:'2',totalMinor:'9007199254740993123',lastPurchaseDate:'2026-12-16'});
 assert.ok(f.calls.some(c=>c.table==='sales_document as s'&&c.method==='where'&&c.args[0]['s.customer_id']===ref(9)&&c.args[0]['s.assembly_state']==='COMPLETED'));
 assert.ok(f.calls.some(c=>c.table==='locations_user_grant'&&c.method==='where'&&c.args[0].user_id===ref(1)));
 assert.ok(f.calls.some(c=>c.table==='locations_location as l'&&c.method==='where'&&c.args[0]==='l.type'&&c.args[1]==='BRANCH'));
 const denied=fixture({},['customers.view']);await assert.rejects(()=>denied.store.customerSummary(req,ref(9)),/Denied/);assert.equal(denied.calls.length,1);
});
test('nonserialized page cursor continues safely; original device identifiers are batched, not current stock filtered',async()=>{
 const unit=ref(5),next={...row,line_id:ref(4),unit_id:unit,unit_sort:unit,serialized:'true',product_label:'QA phone'};
 const f=fixture({'sales_document as s':[row,next]});
 const page=await f.store.customerProducts(req,ref(9),{limit:'1'});
 assert.equal(page.items[0].quantity,'2.000000');assert.equal(page.items[0].serial,null);assert.ok(page.nextCursor);
 assert.ok(!f.calls.some(c=>c.table==='inventory_unit'));
 const g=fixture({'sales_document as s':[next],inventory_unit:[{id:unit,serial_display:'QA-SERIAL'}],inventory_imei:[{unit_id:unit,imei:'123456789012345'}]});
 const result=await g.store.customerProducts(req,ref(9),{limit:'1',cursor:page.nextCursor});
 assert.deepEqual(result.items.map(x=>[x.quantity,x.serial,x.imeis]),[['1','QA-SERIAL',['123456789012345']]]);
 assert.ok(g.calls.some(c=>c.table==='sales_document as s'&&c.method==='whereRaw'&&c.args[1].includes(zero)));
 assert.ok(g.calls.some(c=>c.table==='inventory_unit'&&c.method==='whereIn'&&c.args[0]==='id'));
 assert.ok(!g.calls.some(c=>c.table==='inventory_unit'&&c.method==='where'));
 await assert.rejects(()=>g.store.customerProducts(req,ref(8),{limit:'1',cursor:page.nextCursor}));
 const denied=fixture({},['customers.view','sales.history.view']);await assert.rejects(()=>denied.store.customerProducts(req,ref(9),{}),/Denied/);
 const broken=fixture({'sales_document as s':[{...row,serialized:'true'}]});await assert.rejects(()=>broken.store.customerProducts(req,ref(9),{}));
 await assert.rejects(()=>historicalSaleIdentifiers(g.tx,{...g.actor,actions:['customers.view']},[unit]));
});
