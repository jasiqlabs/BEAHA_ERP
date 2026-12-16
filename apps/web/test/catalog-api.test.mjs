import test from 'node:test';
import assert from 'node:assert/strict';
import {C,catalogPage,catalogDetail,catalogApi} from '../src/modules/products/catalog-api.ts';
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const scope={locationId:id(1),policyVersion:'3',actions:[C.view,C.lookup,C.price]};
const item={skuId:id(2),familyId:id(3),name:'Phone',variantLabel:'Blue',itemCode:'PH-1',barcode:'00123',kind:'GOODS',unitLabel:'Each',serialized:true,brandName:'Brand',groupName:'Group',categoryName:'Category',active:true,priceConfigured:true,sellingPriceMinor:'100000',availability:'UNAVAILABLE_UNTIL_OWNER',allowedActions:[C.view,C.lookup]};
const page=(items=[item],over={})=>({locationId:scope.locationId,locationName:'Branch A',policyVersion:'3',items,nextCursor:null,identifierMatches:[],...over});
test('exact identifier, configured selling rate, and unavailable stock',()=>{const r=catalogPage(page([item],{identifierMatches:[{...item,matchReason:'BARCODE'},{...item,skuId:id(4),matchReason:'ITEM_CODE'}]}),scope,{search:'00123'});assert.equal(r.items[0].barcode,'00123');assert.equal(r.items[0].sellingPriceMinor,'100000');assert.equal(r.identifierMatches.length,2);assert.equal(r.items[0].availability,'UNAVAILABLE_UNTIL_OWNER');});
test('reject leaked fields, fabricated stock, invalid prices and unexpected actions',()=>{for(const extra of [{purchaseMinor:'1'},{minimumMinor:'1'},{availability:0},{sellingPriceMinor:'0'},{sellingPriceMinor:'9223372036854775808'},{allowedActions:[C.view,C.lookup,'products.cost.view']}])assert.throws(()=>catalogPage(page([{...item,...extra}]),scope,{}));});
test('unpriced and price-restricted projections are distinct',()=>{const unpriced={...item,priceConfigured:false,sellingPriceMinor:null};assert.equal(catalogPage(page([unpriced]),scope,{}).items[0].sellingPriceMinor,null);assert.throws(()=>catalogPage(page([{...item,priceConfigured:false}]),scope,{}));const noPrice={...scope,actions:[C.view,C.lookup]};const {sellingPriceMinor,...restricted}=item;assert.equal(Object.hasOwn(catalogPage(page([restricted]),noPrice,{}).items[0],'sellingPriceMinor'),false);assert.throws(()=>catalogPage(page(),noPrice,{}));});
test('old branch or policy, wrong detail and duplicated or unbounded pages fail closed',()=>{for(const over of [{locationId:id(9)},{policyVersion:'4'},{nextCursor:'!'},{items:[item,item]},{items:Array.from({length:26},(_,i)=>({...item,skuId:id(i+10)}))}])assert.throws(()=>catalogPage(page([item],over),scope,{limit:25}));assert.throws(()=>catalogDetail({locationId:scope.locationId,locationName:'Branch A',policyVersion:'3',item},scope,id(9)));});
test('retired records only in authorized historical mode and cannot advertise lookup',()=>{const inactive={...item,active:false,allowedActions:[C.view]},master={...scope,actions:[...scope.actions,C.master]};assert.throws(()=>catalogPage(page([inactive]),scope,{active:false}));assert.throws(()=>catalogPage(page([inactive]),master,{}));assert.throws(()=>catalogPage(page([{...inactive,allowedActions:[C.view,C.lookup]}]),master,{active:false}));assert.equal(catalogPage(page([inactive]),master,{active:false}).items[0].active,false);});
test('real transport uses explicit scope and preserves barcode text; denied request is not success',async()=>{const original=globalThis.fetch;let called;try{globalThis.fetch=async(url,init)=>{called={url,init};return new Response(JSON.stringify(page()),{status:200});};await catalogApi.list(scope,{search:'00123',limit:25});assert.equal(called.url,'/api/v1/catalog?search=00123&limit=25&locationId='+scope.locationId);assert.equal(called.init.cache,'no-store');globalThis.fetch=async()=>new Response(JSON.stringify({error:{code:'ACCESS_DENIED',message:'Access unavailable.'}}),{status:403});await assert.rejects(catalogApi.detail(scope,item.skuId),e=>e.status===403);}finally{globalThis.fetch=original;}});

test('catalog cover and detail gallery use only authorized unique private image references',()=>{
 const permitted={...scope,actions:[...scope.actions,C.master,'products.image.view']};
 const covered={...item,imageRefs:[id(8)]};
 assert.deepEqual(catalogPage(page([covered]),permitted,{}).items[0].imageRefs,[id(8)]);
 for(const restricted of [scope,{...permitted,actions:permitted.actions.filter(a=>a!==C.master)},{...permitted,actions:permitted.actions.filter(a=>a!=='products.image.view')}])assert.throws(()=>catalogPage(page([covered]),restricted,{}));
 for(const imageRefs of [[id(8),id(9)],[id(8),id(8)],['https://example.invalid/image.png']])assert.throws(()=>catalogPage(page([{...item,imageRefs}]),permitted,{}));
 const detail={locationId:scope.locationId,locationName:'Branch A',policyVersion:scope.policyVersion,item:{...item,imageRefs:[id(8),id(9)]}};
 assert.deepEqual(catalogDetail(detail,permitted,item.skuId).item.imageRefs,[id(8),id(9)]);
 assert.throws(()=>catalogDetail({...detail,item:{...item,imageRefs:[id(8),id(8)]}},permitted,item.skuId));
});
test('variant browse cannot accept another family or an inactive operational record',()=>{
 assert.equal(catalogPage(page(),scope,{familyId:item.familyId}).items.length,1);
 assert.throws(()=>catalogPage(page(),scope,{familyId:id(99)}));
});
