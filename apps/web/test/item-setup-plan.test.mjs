import test from 'node:test';
import assert from 'node:assert/strict';
import {blankSetup,setupGrants,prepareInitialSetup,hasSetup,initialRateAction,resolveInitialTargets,initialSkuConflict,confirmedImageStages} from '../src/modules/products/item-setup-plan.ts';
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

test('shared image picker enforces the remaining six-image capacity and existing MIME and size limits',async()=>{
 const {canAppendProductImages}=await import('../src/modules/products/product-image-selection.ts');
 const photo=new File(['image'],'sample.jpg',{type:'image/jpeg'});
 assert.equal(canAppendProductImages(4,[photo,photo]),true);
 assert.equal(canAppendProductImages(5,[photo,photo]),false);
 assert.equal(canAppendProductImages(6,[photo]),false);
 assert.equal(canAppendProductImages(0,[]),false);
 assert.equal(canAppendProductImages(0,[new File(['x'],'sample.svg',{type:'image/svg+xml'})]),false);
 assert.equal(canAppendProductImages(0,[new File([],'empty.png',{type:'image/png'})]),false);
 assert.equal(canAppendProductImages(0,[new File([new Uint8Array(5*1024*1024+1)],'large.jpg',{type:'image/jpeg'})]),false);
});
test('cover ordering is immutable and remains attached to the correct variant through initial setup',async()=>{
 const {moveProductImage}=await import('../src/modules/products/product-image-selection.ts');
 const a=new File(['front'],'black-front.png',{type:'image/png'}),b=new File(['back'],'black-back.png',{type:'image/png'}),c=new File(['white'],'white.png',{type:'image/png'});
 const black=[a,b],white=[c],ordered=moveProductImage(black,1,0);
 assert.deepEqual(black,[a,b]);assert.deepEqual(ordered,[b,a]);assert.deepEqual(white,[c]);assert.deepEqual(moveProductImage(black,0,-1),black);
 const x=sku('BLACK','00123',{Color:'Black'}),y=sku('WHITE','00124',{Color:'White'});
 const targets=resolveInitialTargets([make(x,{files:ordered,purchase:'20'}),make(y,{files:white,purchase:'21'})],[saved(y,2),saved(x,1)]);
 assert.deepEqual(targets.map(t=>[t.sku.id,t.plan.files.map(f=>f.name),t.plan.rate.purchaseMinor]),[[id(1),['black-back.png','black-front.png'],'2000'],[id(2),['white.png'],'2100']]);
});

test('draft identity validation follows backend code, barcode and variant uniqueness',()=>{
 const a=sku('ABC','00123',{Color:'Black',Size:'M'});
 assert.equal(initialSkuConflict([a,sku('abc','00124',{Color:'White'})])?.index,1);
 assert.match(initialSkuConflict([a,sku('DEF','00123',{Color:'White'})])?.message??'',/barcode/);
 assert.match(initialSkuConflict([a,sku('DEF','00124',{Size:'M',Color:'Black'})])?.message??'',/variant/);
 assert.equal(initialSkuConflict([a,sku('DEF','123',{Color:'black'})]),null);
 assert.equal(initialSkuConflict([sku('A',null,{}),sku('B',null,{Color:'Blue'})]),null);
 assert.equal(initialSkuConflict([sku('A',null,{}),sku('B',null,{})])?.index,1);
 assert.equal(initialSkuConflict([a]),null);
});

test('staged image links preserve cover ordering without a second file upload',()=>{
 const a=new File(['one'],'one.png',{type:'image/png'}),b=new File(['two'],'two.png',{type:'image/png'}),now=Date.parse('2026-12-17T00:00:00Z');
 const one={stageId:id(101),expiresAt:'2026-12-17T00:30:00Z'},two={stageId:id(102),expiresAt:'2026-12-17T00:30:00Z'};
 const stages=new Map([[a,one],[b,two]]);
 assert.deepEqual(confirmedImageStages([b,a],stages,now),[two,one]);
 assert.deepEqual(confirmedImageStages([],stages,now),[]);
 assert.throws(()=>confirmedImageStages([a],new Map(),now),/Upload or refresh/);
 assert.throws(()=>confirmedImageStages([a],stages,Date.parse(one.expiresAt)),/Upload or refresh/);
 assert.throws(()=>confirmedImageStages([a,a],stages,now),/repeated/);
 assert.throws(()=>confirmedImageStages([a],new Map([[a,{...one,expiresAt:'invalid'}]]),now),/Upload or refresh/);
});
