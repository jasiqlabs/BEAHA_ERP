import test from 'node:test';
import assert from 'node:assert/strict';
import {parseImageLinks,usableStage,currentOwnedImage} from '../src/modules/products/product-image-policy.ts';
import {productImageStorage} from '../src/modules/products/product-image-service.ts';
import {FirebaseInventoryImages} from '../src/platform/firebase-inventory-images.ts';
const a='11111111-1111-4111-8111-111111111111',b='22222222-2222-4222-8222-222222222222',c='33333333-3333-4333-8333-333333333333',now=new Date('2026-11-27T12:00:00Z');
const body={stageIds:[a],existingOwnedRefs:[b],expectedVersion:'1',requestKey:c};
const stage={id:a,actor_id:b,sku_id:null,stored_at:new Date(now-1000),bound_at:null,expires_at:new Date(+now+1000),delete_claimed_at:null,deleted_at:null,ordinal:null};
test('link request validates exact fields and preserves ordered refs',()=>{assert.deepEqual(parseImageLinks(body),body);assert.deepEqual(parseImageLinks({...body,stageIds:[],existingOwnedRefs:[]}).stageIds,[]);assert.throws(()=>parseImageLinks({...body,storageRef:a}),e=>e.field==='images');});
test('duplicate and excessive refs rejected across both groups',()=>{assert.throws(()=>parseImageLinks({...body,existingOwnedRefs:[a]}));assert.throws(()=>parseImageLinks({...body,stageIds:Array(7).fill(a)}));assert.throws(()=>parseImageLinks({...body,stageIds:['../escape']}));assert.throws(()=>parseImageLinks({...body,expectedVersion:'0'}),e=>e.field==='expectedVersion');});
test('stage belongs to same actor, is durable and unexpired',()=>{assert.equal(usableStage(stage,b,now),true);assert.equal(usableStage(stage,c,now),false);for(const patch of [{stored_at:null},{bound_at:now},{sku_id:c},{delete_claimed_at:now},{deleted_at:now},{expires_at:now}])assert.equal(usableStage({...stage,...patch},b,now),false);});
test('current image belongs to exact SKU; historical and stage refs not current',()=>{const bound={...stage,sku_id:c,bound_at:now,ordinal:1};assert.equal(currentOwnedImage(bound,c),true);assert.equal(currentOwnedImage(bound,b),false);assert.equal(currentOwnedImage({...bound,ordinal:null},c),false);assert.equal(currentOwnedImage(stage,c),false);});
test('product image storage defaults to firebase when enabled and blocks local in production',async()=>{
 assert.equal(productImageStorage({BEAHA_PRODUCT_IMAGES_ENABLED:'true'}) instanceof FirebaseInventoryImages,true);
 await assert.rejects(()=>productImageStorage({BEAHA_PRODUCT_IMAGES_ENABLED:'false'}).ready());
 await assert.rejects(()=>productImageStorage({NODE_ENV:'production',BEAHA_PRODUCT_IMAGES_ENABLED:'true',BEAHA_PRODUCT_STORAGE_PROVIDER:'local',BEAHA_PRODUCT_PRIVATE_DIR:'/tmp/beaha-product-images'}).ready());
});
