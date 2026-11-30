import test from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
const path=new URL('../src/modules/complaints/complaint-linkage.ts',import.meta.url).href;
const boundary=String.raw`export const denied=()=>Object.assign(new Error('Denied'),{status:403});
export const invalid=(field,message)=>Object.assign(new Error(message),{field});
export function requireActions(a,...keys){if(keys.some(k=>!a.actions.includes(k)))throw denied();}
export async function resolveScope(a,p,branch,mode,tx){if(branch!==tx.branch)throw denied();return {type:tx.type};}
export async function complaintSaleIdentity(tx){tx.calls.push('sale');return tx.sale;}
export async function customerSnapshot(a,b,c,tx){tx.calls.push('customer');requireActions(a,'customers.lookup');return tx.customer;}
export async function complaintProductIdentity(tx){tx.calls.push('product');return tx.product;}
export async function complaintPhysicalIdentity(tx){tx.calls.push('unit');return tx.unit;}`;
const hook=registerHooks({resolve(s,c,n){if(c.parentURL===path&&/^\.\.\/(identity|locations|customers|products|inventory|sales)\/public\.ts$/.test(s))return {url:'data:text/javascript,'+encodeURIComponent(boundary),shortCircuit:true};return n(s,c);}});
const {verifyComplaintContact}=await import(path);hook.deregister();
const actor={actions:['complaints.view','complaints.create','complaints.lookup','customers.lookup']};
const linked={customerId:'c',name:'QA Customer',mobile:'+919000000000',address:'QA address',skuId:'sku',productName:'Phone',brandName:'Brand',categoryName:'Device',companyName:null,unitId:'unit',serial:'SER-A',imei:'123456789012345',sourceSaleId:'sale',kind:'SERVICE',description:'Repair'};
const fixture=()=>({branch:'A',type:'BRANCH',calls:[],sale:{customerId:'c'},customer:{name:linked.name,mobile:linked.mobile},product:{productName:linked.productName,brandName:linked.brandName,categoryName:linked.categoryName},unit:{skuId:'sku',serialDisplay:'SER-A',imeis:[linked.imei],soldSaleRef:'sale'}});
const verify=(tx,x=linked,a=actor,b='A')=>verifyComplaintContact(tx,a,b,x,'complaints.create');
test('manual complaint does not call any reference owner',async()=>{const tx=fixture();const result=await verify(tx,{...linked,customerId:null,skuId:null,unitId:null,sourceSaleId:null},{actions:['complaints.view','complaints.create']});assert.equal(result.source_sale_id,null);assert.deepEqual(tx.calls,[]);});
test('verified linkage calls scoped owners in approved order and emits no money',async()=>{const tx=fixture();const result=await verify(tx);assert.deepEqual(tx.calls,['sale','customer','product','unit']);assert.equal(result.unit_id,'unit');assert.equal(result.source_sale_id,'sale');assert.equal(Object.keys(result).length,15);});
test('wrong branch, warehouse and missing permissions deny before lookup',async()=>{for(const [tx,a,b] of [[fixture(),actor,'B'],[{...fixture(),type:'WAREHOUSE'},actor,'A'],[fixture(),{actions:['complaints.view']},'A'],[fixture(),{actions:['complaints.view','complaints.create']},'A']]){await assert.rejects(verify(tx,linked,a,b),{status:403});assert.deepEqual(tx.calls,[]);}});
test('source customer mismatch and incomplete source identifiers fail closed',async()=>{const tx=fixture();await assert.rejects(verify(tx,{...linked,customerId:'other'}),{field:'customerId'});assert.deepEqual(tx.calls,['sale']);await assert.rejects(verify(fixture(),{...linked,skuId:null}),{field:'sourceSaleId'});});
test('changed contact, product and physical identity cannot be treated as verified',async()=>{for(const [patch,field] of [[{mobile:'+919111111111'},'customerId'],[{productName:'Wrong'},'skuId'],[{serial:'WRONG'},'unitId'],[{imei:'999999999999999'},'unitId'],[{sourceSaleId:null},'unitId']])await assert.rejects(verify(fixture(),{...linked,...patch}),{field});const tx=fixture();tx.unit.skuId='other';await assert.rejects(verify(tx),{field:'unitId'});});
