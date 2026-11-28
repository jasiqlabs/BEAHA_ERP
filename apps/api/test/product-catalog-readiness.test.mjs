import test from 'node:test';
import assert from 'node:assert/strict';
import {C} from '../src/modules/products/product-catalog-policy.ts';
import {productCatalogReady} from '../src/modules/products/product-catalog-readiness.ts';
function fixture(installed=true,delivered=[C.view,C.lookup]){
 const calls=[];
 const db=table=>{calls.push(table);return {
 where(v){assert.deepEqual(v,table==='knex_migrations'?{name:'025_products_catalog_actions.mjs'}:{delivered:true,scope_kind:'location',module_key:'products'});return this;},
 async first(v){assert.equal(v,'name');return installed?{name:'025_products_catalog_actions.mjs'}:undefined;},
 whereIn(k,v){assert.equal(k,'action_key');assert.deepEqual(v,[C.view,C.lookup]);return this;},
 async pluck(v){assert.equal(v,'action_key');return delivered;}
 };};return {db,calls};
}
test('catalog readiness requires exact migration and both location-scoped delivered actions',async()=>{const f=fixture();assert.equal(await productCatalogReady(f.db),true);assert.deepEqual(f.calls,['knex_migrations','identity_actions']);});
test('catalog readiness fails closed without migration or either action',async()=>{const f=fixture(false);assert.equal(await productCatalogReady(f.db),false);assert.deepEqual(f.calls,['knex_migrations']);for(const actions of [[C.view],[C.lookup],[],[C.view,C.view]])assert.equal(await productCatalogReady(fixture(true,actions).db),false);});
