import test from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {createHash} from 'node:crypto';
const url=new URL('../src/modules/sales/sales-document-store.ts',import.meta.url).href;
const key='beaha-sale-document-store';
const stub=`
const f=()=>globalThis[Symbol.for(${JSON.stringify(key)})];
export const invalid=(field,message)=>new Error(message);
export const denied=()=>new Error('Denied');
export const stale=()=>new Error('Stale');
export function id(v){if(typeof v!=='string'||!v)throw new Error('Invalid reference');return v;}
export function requireActions(a,...actions){if(actions.some(x=>!a.actions.includes(x)))throw denied();}
export const changeDigest=(key,a,r,p)=>Buffer.alloc(32,1);
export async function resolveScope(){return f().scope;}
`;
const hook=registerHooks({resolve(specifier,context,next){return (context.parentURL===url||context.parentURL===new URL('../src/modules/sales/sales-operation-digest.ts',import.meta.url).href)&&['../identity/public.ts','../locations/public.ts'].includes(specifier)?{url:'data:text/javascript,'+encodeURIComponent(stub),shortCircuit:true}:next(specifier,context);}});
const {lockSaleDocumentWriter}=await import(url);hook.deregister();
const ref=n=>`10000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const series={branchId:ref(1),registrationId:ref(2),registrationVersion:'4',financialYearKey:'TEST',classification:'GST',seriesRef:ref(3),seriesKey:'RETAIL',prefix:'TEST/',seriesVersion:'2',bindingVersion:'3',documentPolicyRef:'test-policy',templateRevision:'test-template'};
const actor={user:{id:ref(4)},actions:['sales.pos.view','sales.pos.quote','sales.pos.complete','sales.pos.payment_record']};
const fixture={saleId:ref(5),requestKey:ref(6),input:{branchId:series.branchId,customerId:ref(7),lines:[{lineKey:'one',skuId:ref(8),unitId:ref(9),qty:'1',serialUnitRefs:[]}],deliveryRequired:false,payments:[{mode:'CASH',amountMinor:'3000'}]},businessDate:'2026-11-28',customer:{name:'Synthetic customer'},registration:{name:'Synthetic seller'},policy:{strategy:'synthetic'},money:[{lineKey:'one',classification:'GST',basis:'INCLUSIVE',grossMinor:'11800',itemDiscountMinor:'1180',billDiscountMinor:'0',postTaxDiscountMinor:'0',taxableMinor:'9000',cgstMinor:'810',sgstMinor:'810',igstMinor:'0',linePayableMinor:'10620'}],tie:'UP',payableMinor:'10600',allowUnpaid:false,lines:[{id:ref(10),lineKey:'one',baseQty:'1',numerator:'1',denominator:'1',unitPriceMinor:'11800',product:{name:'Synthetic item'},rate:{version:'1'},tax:{version:'1'},discount:{}}],invoiceDisplay:'TEST/100',receipts:[{display:'TEST-R100',templateRevision:'test-receipt'}]};
function setup(patch={}){
 const f={scope:{type:'BRANCH',registration:{id:series.registrationId,version:'4'}},seriesRows:[{series_id:series.seriesRef,series_key:'RETAIL',prefix:'TEST/',series_version:'2',binding_version:'3',policy_ref:'test-policy',template_revision:'test-template'}],counter:'100',writes:[],counterRows:1,finalRows:1,...patch};
 globalThis[Symbol.for(key)]=f;
 const tx=table=>{const q={where(criteria){q.criteria=criteria;return q;},forUpdate(){return q;},async first(){return {next_number:f.counter};},async update(values){f.writes.push({table,criteria:q.criteria,values});return table==='sales_series'?f.counterRows:f.finalRows;},async insert(values){f.writes.push({table,values});}};return q;};
 tx.raw=async()=>({rows:f.seriesRows});return {f,tx};
}
const operationKey=Buffer.alloc(32,2);
test('exact counter allocation and invoice assembly, receipt and audit evidence, no premature writes',async()=>{
 const {f,tx}=setup(),w=await lockSaleDocumentWriter(tx,actor,series);assert.equal(w.counter,'100');assert.equal(f.writes.length,0);
 const result=await w.write(fixture,operationKey);assert.deepEqual(f.writes.map(w=>w.table),['sales_series','sales_document','sales_line','sales_allocation','sales_operation','sales_audit','sales_document']);assert.equal(f.writes[0].values.next_number,'101');assert.equal(f.writes[1].values.assembly_state,'ASSEMBLING');assert.equal(f.writes.at(-1).values.assembly_state,'COMPLETED');assert.equal(f.writes[1].values.payable_minor,'10600');assert.equal(f.writes[1].values.paid_minor,'3000');assert.equal(result.outstandingMinor,'7600');assert.deepEqual(result.receiptDisplays,['TEST-R100']);await assert.rejects(w.write(fixture,operationKey));
});
test('denied scope, missing/stale series or exhausted counter cannot allocate',async()=>{for(const patch of [{scope:{type:'WAREHOUSE'}},{scope:{type:'BRANCH',registration:{id:ref(11),version:'4'}}},{seriesRows:[]},{counter:'9223372036854775807'}]){const {f,tx}=setup(patch);await assert.rejects(lockSaleDocumentWriter(tx,actor,series));assert.equal(f.writes.length,0);}});
test('mismatched receipt count, stale money, forbidden payment or missing unpaid policy cause no write',async()=>{for(const [x,a] of [[{...fixture,receipts:[]},actor],[{...fixture,payableMinor:'10700'},actor],[fixture,{...actor,actions:actor.actions.slice(0,3)}],[{...fixture,input:{...fixture.input,payments:[]},receipts:[]},actor]]){const {f,tx}=setup(),w=await lockSaleDocumentWriter(tx,a,series);await assert.rejects(w.write(x,operationKey));assert.equal(f.writes.length,0);}});
test('counter conflict stops before header insert, final update conflict rejects result',async()=>{for(const patch of [{counterRows:0},{finalRows:0}]){const {f,tx}=setup(patch),w=await lockSaleDocumentWriter(tx,actor,series);await assert.rejects(w.write(fixture,operationKey));if(patch.counterRows===0)assert.equal(f.writes.length,1);}});

test('inactive finance receiving seam writes expected allocation separately and assembles link before operation/final state',async()=>{const {f,tx}=setup(),financeActor={...actor,actions:[...actor.actions,'finance.do.lookup']},w=await lockSaleDocumentWriter(tx,financeActor,series);const result=await w.write(fixture,operationKey,{source:{kind:'FINANCE_DO',evidenceId:ref(20)},expectedFinanceMinor:'7000',receipt:{display:'TEST-R101',templateRevision:'test-receipt'},assemble:async(saleId,currentTx)=>{assert.equal(saleId,fixture.saleId);assert.equal(currentTx,tx);await currentTx('finance_do_use').insert({sale_id:saleId});}});assert.equal(f.writes[1].values.paid_minor,'3000');assert.equal(f.writes[1].values.expected_finance_minor,'7000');assert.equal(result.customerOutstandingMinor,'600');assert.equal(result.outstandingMinor,'7600');assert.equal(result.receiptDisplays.length,1);assert.ok(f.writes.findIndex(v=>v.table==='finance_do_use')<f.writes.findIndex(v=>v.table==='sales_operation'));});
test('finance overpayment or link failure never finalizes sale',async()=>{const financeActor={...actor,actions:[...actor.actions,'finance.do.lookup']},source={kind:'FINANCE_DO',evidenceId:ref(20)};let z=setup(),w=await lockSaleDocumentWriter(z.tx,financeActor,series);await assert.rejects(w.write(fixture,operationKey,{source,expectedFinanceMinor:'7601',receipt:{display:'TEST-R101',templateRevision:'test-receipt'},assemble:async()=>{throw Error('must not run');}}));assert.equal(z.f.writes.length,0);z=setup();w=await lockSaleDocumentWriter(z.tx,financeActor,series);await assert.rejects(w.write(fixture,operationKey,{source,expectedFinanceMinor:'7000',receipt:{display:'TEST-R101',templateRevision:'test-receipt'},assemble:async()=>{throw Error('link failed');}}),/link failed/);assert.ok(!z.f.writes.some(v=>v.table==='sales_operation'||v.values?.assembly_state==='COMPLETED'));});
