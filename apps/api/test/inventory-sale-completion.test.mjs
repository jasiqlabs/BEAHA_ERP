import test from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {createHash} from 'node:crypto';
import {ApiFault} from '../src/platform/http-fault.ts';
const stockUrl=new URL('../src/modules/inventory/inventory-sale-stock.ts',import.meta.url).href;
const faultUrl=new URL('../src/platform/http-fault.ts',import.meta.url).href;
const fixtureKey='beaha-sale-stock-completion';
const stub=`import {ApiFault} from ${JSON.stringify(faultUrl)};
import {createHash} from 'node:crypto';
const f=()=>globalThis[Symbol.for(${JSON.stringify(fixtureKey)})];
export const denied=()=>new ApiFault(403,{code:'ACCESS_DENIED',message:'Access denied.'});
export const invalid=(field,message)=>new ApiFault(422,{code:'VALIDATION',field,message});
export function requireActions(a,...keys){if(keys.some(k=>!a.actions.includes(k)))throw denied();}
export function id(v,field){if(typeof v!=='string'||!(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v)))throw invalid(field,'Choose a valid record.');return v.toLowerCase();}
export const nextVersion=v=>String(BigInt(v)+1n);
export const changeDigest=(k,a,r,p)=>createHash('sha256').update(JSON.stringify([a,r,p])).digest();
export async function resolveScope(a,action,branch,mode){f().calls.push(['scope',action,branch,mode]);return f().scope;}
export async function prepareSaleStockLines(a,branch,lines){f().calls.push(['products',branch]);return lines.map(l=>({...f().products[l.skuId],skuId:l.skuId,baseQty:l.qty}));}
`;
const boundary=new Set(['../identity/public.ts','../locations/public.ts','../products/public.ts']);
const hook=registerHooks({resolve(specifier,context,next){return context.parentURL===stockUrl&&boundary.has(specifier)?{url:'data:text/javascript,'+encodeURIComponent(stub),shortCircuit:true}:next(specifier,context);}});
const {reviewSaleStock,lockSaleStockForCompletion}=await import(stockUrl);
hook.deregister();
const id=n=>`10000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const branch=id(1),serialSku=id(2),qtySku=id(3),serviceSku=id(4),unit=id(5),physical=id(6),sale=id(7);
const actor={user:{id:id(8)},actions:['sales.pos.view','sales.pos.quote','sales.pos.complete']};
const lines=[{skuId:serialSku,unitId:unit,qty:'1',serialUnitRefs:[physical]},{skuId:qtySku,unitId:unit,qty:'2.5',serialUnitRefs:[]},{skuId:serviceSku,unitId:unit,qty:'1',serialUnitRefs:[]}];
function setup(overrides={}){
 const f={calls:[],scope:{type:'BRANCH'},products:{[serialSku]:{kind:'GOODS',serialized:true},[qtySku]:{kind:'GOODS',serialized:false},[serviceSku]:{kind:'SERVICE',serialized:false}},balances:[{sku_id:serialSku,available_qty:'1',version:'2'},{sku_id:qtySku,available_qty:'5',version:'3'}],units:[{id:physical,sku_id:serialSku,version:'7',serial_display:'Synthetic serial'}],imeis:[{unit_id:physical,imei:'000000000000001'}],prior:null,stockRows:2,unitRows:1,...overrides};
 globalThis[Symbol.for(fixtureKey)]=f;
 const tx=table=>{const q={where(v){f.calls.push([table,'where',v]);return q;},whereIn(k,v){f.calls.push([table,'whereIn',k,v]);return q;},orderBy(k){f.calls.push([table,'order',k]);return q;},select(){return q;},forShare(){f.calls.push([table,'SHARE']);return q;},forUpdate(){f.calls.push([table,'UPDATE']);return q;},first(){return Promise.resolve(f.prior);},insert(rows){f.calls.push([table,'insert',rows]);return Promise.resolve();},then(resolve,reject){return Promise.resolve(table==='inventory_balance'?f.balances:table==='inventory_unit'?f.units:table==='inventory_imei'?f.imeis:[]).then(resolve,reject);}};return q;};
 tx.raw=async(sql,params)=>{f.calls.push(['sql',sql,params]);return {rowCount:sql.includes('inventory_unit')?f.unitRows:f.stockRows};};
 return {f,tx};
}
const key=Buffer.alloc(32,1),refs=[id(11),id(12),id(13)];
test('quote takes shared locks, never writes, returns canonical physical identity',async()=>{const {f,tx}=setup();const facts=await reviewSaleStock(tx,actor,branch,lines);assert.equal(facts.units[0].unitRef,physical);assert.ok(f.calls.some(c=>c[0]==='inventory_balance'&&c[1]==='SHARE'));assert.ok(f.calls.some(c=>c[0]==='inventory_unit'&&c[1]==='SHARE'));assert.ok(!f.calls.some(c=>c[0]==='sql'||c[1]==='insert'||c[1]==='UPDATE'));});
test('completion locks once, emits exact sold state and aggregate deductions, no stock movement for service',async()=>{const {f,tx}=setup();const prepared=await lockSaleStockForCompletion(tx,actor,branch,lines);assert.ok(f.calls.some(c=>c[0]==='inventory_balance'&&c[1]==='UPDATE'));assert.ok(f.calls.some(c=>c[0]==='inventory_unit'&&c[1]==='UPDATE'));assert.ok(!f.calls.some(c=>c[1]==='SHARE'));assert.ok(!f.calls.some(c=>c[0]==='sql'));prepared.facts.lines[0].serialUnitRefs.length=0;const result=await prepared.post(sale,refs,key);assert.equal(result.lines[2].movementRefs.length,0);const writes=f.calls.filter(c=>c[0]==='sql');assert.equal(writes.length,2);assert.match(writes[0][1],/state='SOLD'/);assert.deepEqual(writes[0][2],[sale,physical,serialSku,refs[0],'7','8',branch]);assert.deepEqual(writes[1][2],[serialSku,'0','1','2','3',qtySku,'2.5','2.5','3','4',branch]);const movements=f.calls.find(c=>c[0]==='inventory_movement'&&c[1]==='insert')[2];assert.deepEqual(movements.map(m=>[m.source_ref,m.line_ref,m.unit_id,m.available_delta,m.to_state]),[[sale,refs[0],physical,'-1','SOLD'],[sale,refs[1],null,'-2.5',null]]);await assert.rejects(prepared.post(sale,refs,key));});
test('missing completion grant, warehouse, insufficient stock and unavailable serial fail before writes',async()=>{for(const [patch,a] of [[{}, {...actor,actions:actor.actions.slice(0,2)}],[{scope:{type:'WAREHOUSE'}},actor],[{balances:[]},actor],[{units:[]},actor]]){const {f,tx}=setup(patch);await assert.rejects(lockSaleStockForCompletion(tx,a,branch,lines));assert.ok(!f.calls.some(c=>c[0]==='sql'||c[1]==='insert'));}});
test('already posted, stale unit or balance rejection does not append movements',async()=>{for(const patch of [{prior:{id:id(20)}},{unitRows:0},{stockRows:0}]){const {f,tx}=setup(patch),prepared=await lockSaleStockForCompletion(tx,actor,branch,lines);await assert.rejects(prepared.post(sale,refs,key));assert.ok(!f.calls.some(c=>c[1]==='insert'));}});
test('service-only bill never writes inventory or constructs a balance update',async()=>{const {f,tx}=setup({balances:[],units:[],imeis:[]});const prepared=await lockSaleStockForCompletion(tx,actor,branch,[lines[2]]);assert.deepEqual(await prepared.post(sale,[refs[2]],key),{lines:[{lineRef:refs[2],movementRefs:[]}]});assert.ok(!f.calls.some(c=>c[0]==='sql'||c[1]==='insert'));});
