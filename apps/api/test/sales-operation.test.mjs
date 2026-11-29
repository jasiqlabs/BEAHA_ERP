import test from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
const url=new URL('../src/modules/sales/sales-operation.ts',import.meta.url).href,digestUrl=new URL('../src/modules/sales/sales-operation-digest.ts',import.meta.url).href;
const symbol='beaha-sale-recovery';
const stub=`import {createHash} from 'node:crypto';
const f=()=>globalThis[Symbol.for(${JSON.stringify(symbol)})];
export function requireActions(a,...keys){if(keys.some(k=>!a.actions.includes(k)))throw Error('Denied');}
export const denied=()=>Error('Denied'),stale=()=>Error('Stale');
export function id(x){if(typeof x!=='string'||!x)throw Error('Invalid');return x;}
export function changeDigest(key,action,target,{requestKey,...payload}){return createHash('sha256').update(JSON.stringify([action,target,payload])).digest();}
export function assertSamePayload(a,b){if(!a.equals(b))throw Error('Payload changed');}
export async function resolveScope(a,action,branch,mode){f().calls.push(['scope',branch,mode]);if(!f().branches.includes(branch)||mode==='ACTIVE_WRITE'&&!f().active)throw denied();return {type:'BRANCH'};}
export async function saleDeliveryOutcome(tx,a,branch,sale){f().calls.push(['delivery',branch,sale]);return f().delivery;}
`;
const hook=registerHooks({resolve(specifier,context,next){return [url,digestUrl].includes(context.parentURL)&&['../identity/public.ts','../locations/public.ts','../delivery/public.ts'].includes(specifier)?{url:'data:text/javascript,'+encodeURIComponent(stub),shortCircuit:true}:next(specifier,context);}});
const {lockSaleOperation,saleOperationStatus}=await import(url);const {saleOperationDigest}=await import(digestUrl);hook.deregister();
const id=n=>`10000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const actor={user:{id:id(1)},actions:['sales.pos.view','sales.pos.quote','sales.pos.complete','sales.invoice.view']};
const input={branchId:id(2),customerId:id(3),lines:[{lineKey:'one',skuId:id(4),unitId:id(5),qty:'1',serialUnitRefs:[]}],deliveryRequired:false,payments:[{mode:'CASH',amountMinor:'3000'}]},key=id(6),operationKey=Buffer.alloc(32,1);
const op={branch_id:id(2),sale_id:id(7),digest:saleOperationDigest(operationKey,input,key)},doc={id:id(7),invoice_display:'TEST/100',completed_at:new Date('2026-11-28T10:00:00Z'),payable_minor:'10600',paid_minor:'3000'};
function fixture(patch={}){
 const f={calls:[],branches:[input.branchId],active:true,op,doc,receipts:[{receipt_display:'TEST-R100',amount_minor:'3000'}],delivery:undefined,...patch};globalThis[Symbol.for(symbol)]=f;
 const tx=table=>{const q={where(criteria){f.calls.push([table,'where',criteria]);return q;},orderBy(){return q;},async first(){return table==='sales_operation'?f.op:f.doc;},async select(){return f.receipts;}};return q;};
 tx.raw=async(sql,params)=>{f.calls.push(['lock',sql,params]);};return {f,tx};
}
test('same request locks then returns original committed invoice; no expiry or recalculation on replay',async()=>{const {f,tx}=fixture({active:false,delivery:'CONFIRMED'}),r=await lockSaleOperation(tx,actor,input,key,operationKey);assert.equal(r.kind,'REPLAY');assert.deepEqual(r.result,{state:'CONFIRMED',saleRef:id(7),invoiceDisplay:'TEST/100',completedAt:'2026-11-28T10:00:00.000Z',payableMinor:'10600',paidMinor:'3000',outstandingMinor:'7600',receiptDisplays:['TEST-R100'],deliveryOutcome:'CONFIRMED',allowedActions:['sales.invoice.view']});assert.match(f.calls.find(c=>c[0]==='lock')[2][0],/sales\.pos\.complete/);assert.equal(f.calls.some(c=>c[0]==='scope'&&c[2]==='ACTIVE_WRITE'),false);});
test('changed canonical payload, changed branch, revoked original scope and action fail closed',async()=>{for(const [patch,x,a] of [[{}, {...input,customerId:id(8)},actor],[{branches:[id(8)]},{...input,branchId:id(8)},actor],[{branches:[]},input,actor],[{},input,{...actor,actions:[]}]] ){const {f,tx}=fixture(patch);await assert.rejects(lockSaleOperation(tx,a,x,key,operationKey));assert.equal(f.calls.some(c=>c[0]==='sales_document'),false);}const {f,tx}=fixture({branches:[]});await assert.rejects(saleOperationStatus(tx,actor,key));assert.equal(f.calls.some(c=>c[0]==='sales_document'),false);});
test('missing operation is unknown; new checkout requires active branch; inconsistent persisted receipts fail',async()=>{let {tx}=fixture({op:undefined});assert.deepEqual(await saleOperationStatus(tx,actor,key),{state:'UNKNOWN'});assert.equal((await lockSaleOperation(tx,actor,input,key,operationKey)).kind,'NEW');({tx}=fixture({op:undefined,active:false}));await assert.rejects(lockSaleOperation(tx,actor,input,key,operationKey));({tx}=fixture({receipts:[]}));await assert.rejects(saleOperationStatus(tx,actor,key));});

test('finance-bound logical operation cannot replay ordinary or different evidence and requires current finance grants',async()=>{const source={kind:'FINANCE_DO',evidenceId:id(9)},financeActor={...actor,actions:[...actor.actions,'finance.do.lookup','sales.pos.payment_record']},financeOp={...op,digest:saleOperationDigest(operationKey,input,key,source)};let z=fixture({op:financeOp});assert.equal((await lockSaleOperation(z.tx,financeActor,input,key,operationKey,source)).kind,'REPLAY');z=fixture({op:financeOp});await assert.rejects(lockSaleOperation(z.tx,financeActor,input,key,operationKey));z=fixture({op:financeOp});await assert.rejects(lockSaleOperation(z.tx,financeActor,input,key,operationKey,{...source,evidenceId:id(10)}));z=fixture({op:financeOp});await assert.rejects(lockSaleOperation(z.tx,actor,input,key,operationKey,source));assert.equal(z.f.calls.length,0);});
