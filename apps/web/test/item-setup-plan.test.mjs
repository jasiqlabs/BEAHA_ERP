import test from 'node:test';
import assert from 'node:assert/strict';
import {blankSetup,setupGrants,prepareInitialSetup,hasSetup,initialRateAction,resolveInitialTargets} from '../src/modules/products/item-setup-plan.ts';
import {P} from '../src/modules/products/product-api.ts';
import {R} from '../src/modules/products/pricing-api.ts';
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const grants=[P.view,P.create,P.edit,P.imageUpload,R.view,R.edit,R.minimum,R.costView,R.costEdit,R.taxView];
const sku=(code='A',barcode='00123',attributes={Color:'Black'})=>({itemCode:code,barcode,attributes,active:true});
const saved=(s,n,over={})=>({id:id(n),...s,version:'1',eligible:true,allowedActions:[],...over});
const make=(s=sku(),over={},actions=grants)=>prepareInitialSetup(s,{...blankSetup(),...over},actions);
test('empty setup preserves ordinary create even for create-only actor',()=>{
 const p=make(sku(),{},[P.create]);assert.deepEqual(p.rate,{});assert.equal(hasSetup(p),false);
 assert.deepEqual(resolveInitialTargets([p],[]),[]);
});
test('all permitted monetary fields are exact paise, discount false and tax retained',()=>{
 const p=make(sku(),{purchase:'24500.01',sale:'28999',minimum:'27500.10',mrp:'32999',discount:'false',tax:{id:id(8),name:'Configured class'}});
 assert.deepEqual(p.rate,{saleMinor:'2899900',minimumMinor:'2750010',purchaseMinor:'2450001',mrpMinor:'3299900',discountApplicable:false,taxClassId:id(8)});
 assert.equal(initialRateAction(p.rate),R.edit);assert.equal(hasSetup(p),true);
});
test('cost-only grant and action preserve zero as explicit cost',()=>{
 const p=make(sku(),{purchase:'0'},[P.view,R.costView,R.costEdit]);
 assert.deepEqual(p.rate,{purchaseMinor:'0'});assert.equal(initialRateAction(p.rate),R.costEdit);
});
test('server action priority matches edit then minimum then cost',()=>{
 assert.equal(initialRateAction({minimumMinor:'1',purchaseMinor:'2'}),R.minimum);
 assert.equal(initialRateAction({mrpMinor:'3',minimumMinor:'1',purchaseMinor:'2'}),R.edit);
});
test('selling/minimum pair and amount validation before creation',()=>{
 for(const over of [{sale:'10'},{minimum:'5'},{sale:'0',minimum:'0'},{sale:'10',minimum:'11'},{sale:'10.001',minimum:'5'},{purchase:'-2'}])assert.throws(()=>make(sku(),over));
});
test('restricted pricing, cost, tax or image draft is rejected, never silently discarded',()=>{
 for(const [over,omit] of [[{sale:'10',minimum:'5'},R.minimum],[{purchase:'2'},R.costView],[{mrp:'10'},R.edit],[{tax:{id:id(8),name:'Tax'}},R.taxView],[{files:[new Blob(['x'],{type:'image/png'})]},P.imageUpload]])assert.throws(()=>make(sku(),over,grants.filter(a=>a!==omit)));
 assert.equal(setupGrants([P.create,R.view,R.edit,R.minimum]).pair,false);
});
test('valid private images and file limits',()=>{
 const png=new File(['x'],'item.png',{type:'image/png'});
 const p=make(sku(),{files:[png]});assert.equal(p.files[0],png);assert.equal(hasSetup(p),true);
 for(const files of [[new Blob(['x'],{type:'image/svg+xml'})],[new Blob([],{type:'image/png'})],[new Blob([new Uint8Array(5*1024*1024+1)],{type:'image/jpeg'})],Array(7).fill(png)])assert.throws(()=>make(sku(),{files}));
});
test('matches exact SKU identities regardless of returned page order',()=>{
 const a=sku('A','00123',{Color:'Black',Size:'M'}),b=sku('B','00456',{Color:'White'});
 const result=resolveInitialTargets([make(a,{purchase:'10'}),make(b,{purchase:'12'})],[saved(b,2),saved(a,1,{attributes:{Size:'M',Color:'Black'}})]);
 assert.deepEqual(result.map(x=>x.sku.id),[id(1),id(2)]);
});
test('wrong code, barcode, attributes, active state, version, missing or duplicate rows fail closed',()=>{
 const s=sku(),p=make(s,{purchase:'1'});
 for(const rows of [[],[saved(s,1,{itemCode:'a'})],[saved(s,1,{barcode:'123'})],[saved(s,1,{attributes:{Color:'White'}})],[saved(s,1,{active:false})],[saved(s,1,{version:'2'})],[saved(s,1),saved(s,2)]])assert.throws(()=>resolveInitialTargets([p],rows));
 assert.throws(()=>resolveInitialTargets([p,p],[saved(s,1)]));
});
test('unconfigured variants are skipped and no other item is selected',()=>{
 const a=sku('A'),b=sku('B','00002',{Color:'White'});
 const result=resolveInitialTargets([make(a),make(b,{purchase:'2'})],[saved(b,2)]);
 assert.equal(result.length,1);assert.equal(result[0].sku.id,id(2));
});
