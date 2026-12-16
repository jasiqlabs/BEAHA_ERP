import test from 'node:test';
import assert from 'node:assert/strict';
import {productApi,validProductImage,variantLabel} from '../src/modules/products/product-api.ts';
import {RequestFault} from '../src/shared/api.ts';
const a='11111111-1111-4111-8111-111111111111',b='22222222-2222-4222-8222-222222222222',c='33333333-3333-4333-8333-333333333333';
async function withFetch(value,fn,status=200){const old=globalThis.fetch;let calls=[];globalThis.fetch=async(url,options)=>{calls.push({url,options});return new Response(JSON.stringify(value),{status,headers:{'Content-Type':'application/json'}});};try{await fn(calls);}finally{globalThis.fetch=old;}}
const match={skuId:a,familyId:b,name:'Synthetic item',attributes:{Color:'Blue'},itemCode:'00123',barcode:null,active:true};
test('ambiguous exact identifier result retains both distinct human choices',async()=>{await withFetch({items:[],nextCursor:null,identifierMatch:{kind:'AMBIGUOUS',matches:[match,{...match,skuId:c,itemCode:'OTHER',barcode:'00123'}]}},async calls=>{const data=await productApi.families({search:'00123'});assert.equal(data.identifierMatch.kind,'AMBIGUOUS');assert.equal(data.identifierMatch.matches[1].barcode,'00123');assert.equal(calls[0].url,'/api/v1/products?search=00123');});});
test('malformed or duplicate scanner matches are not silently accepted',async()=>{await withFetch({items:[],nextCursor:null,identifierMatch:{kind:'AMBIGUOUS',matches:[match,match]}},async()=>assert.rejects(productApi.families({search:'x'}),e=>e instanceof RequestFault&&e.status===0));});
test('master choice projection uses active filter and never treats absent data as empty',async()=>{await withFetch({items:[{id:a,name:'Synthetic unit',abbreviation:'U',active:true,version:'1',allowedActions:[]}],nextCursor:null},async calls=>{const p=await productApi.masters('unit',{active:true});assert.equal(p.items[0].name,'Synthetic unit');assert.deepEqual(p.items[0].allowedActions,[]);assert.equal(calls[0].url,'/api/v1/product-masters/unit?active=true');});await withFetch({items:[{id:a,name:'Broken'}],nextCursor:null},async()=>assert.rejects(productApi.masters('unit',{})));});
test('malformed successful status receipt remains unknown, not confirmed',async()=>{await withFetch({state:'CONFIRMED',resultRef:b,resultVersion:'2'},async()=>assert.rejects(productApi.familyStatus(a,{active:false,expectedVersion:'1',requestKey:c},'test'),e=>e.status===0));});
test('SKU and image display helpers preserve labels and enforce binary size/type',()=>{assert.equal(variantLabel({Color:'Blue',Size:'M'}),'Color: Blue · Size: M');assert.equal(variantLabel({}),'Default item');assert.equal(validProductImage(new Blob(['x'],{type:'image/png'})),true);assert.equal(validProductImage(new Blob(['x'],{type:'image/svg+xml'})),false);assert.equal(validProductImage(new Blob([new Uint8Array(5*1024*1024+1)],{type:'image/jpeg'})),false);});

const familyRow={id:b,name:'Synthetic phone',kind:'GOODS',brandId:null,brandName:null,groupId:null,groupName:null,categoryId:null,categoryName:null,baseUnitId:c,baseUnitName:'Piece',serialized:true,hsn:null,description:null,active:true,version:'1',allowedActions:['products.master.view']};
const skuRow={id:a,attributes:{Color:'Blue'},itemCode:'SYN-1',barcode:'001234',active:true,eligible:true,version:'1',allowedActions:['products.master.view']};
const familyPage=rows=>({items:rows,nextCursor:null,identifierMatch:{kind:'NONE'}});
test('family count and exact selected-location quantity survive transport, absent differs from zero',async()=>{
 await withFetch(familyPage([{...familyRow,variantCount:3,availableQty:'0'}]),async calls=>{const p=await productApi.families({locationId:a,limit:25});assert.equal(p.items[0].variantCount,3);assert.equal(p.items[0].availableQty,'0');assert.equal(calls[0].url,'/api/v1/products?locationId='+a+'&limit=25');});
 await withFetch(familyPage([{...familyRow,variantCount:3}]),async()=>assert.equal((await productApi.families({locationId:a})).items[0].availableQty,undefined));
 for(const patch of [{availableQty:'-1'},{variantCount:1.5},{kind:'SERVICE',serialized:false,availableQty:'1'},{active:false,availableQty:'1'}])await withFetch(familyPage([{...familyRow,...patch}]),async()=>assert.rejects(productApi.families({locationId:a})));
 await withFetch(familyPage([{...familyRow,availableQty:'1'}]),async()=>assert.rejects(productApi.families({})));
});
test('variant quantity and selling price are distinct exact fields; reject invalid or noneligible quantity',async()=>{
 await withFetch({items:[{...skuRow,availableQty:'2.125',sellingPriceMinor:'2899900'}],nextCursor:null},async()=>{const p=await productApi.skus(b,{locationId:c});assert.equal(p.items[0].availableQty,'2.125');assert.equal(p.items[0].sellingPriceMinor,'2899900');assert.equal(p.items[0].barcode,'001234');});
 for(const patch of [{availableQty:'-2'},{eligible:false,availableQty:'2'},{sellingPriceMinor:'0'}])await withFetch({items:[{...skuRow,...patch}],nextCursor:null},async()=>assert.rejects(productApi.skus(b,{locationId:c})));
 await withFetch({items:[{...skuRow,availableQty:'0'}],nextCursor:null},async()=>assert.rejects(productApi.skus(b,{})));
});
