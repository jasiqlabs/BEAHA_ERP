import test from 'node:test';
import assert from 'node:assert/strict';
import {productPricingReady} from '../src/modules/products/product-pricing-readiness.ts';
const migrations=['023_products_pricing.mjs','024_products_pricing_actions.mjs'];
const actions=['products.pricing.view','products.pricing.edit','products.pricing.minimum_edit','products.cost.view','products.cost.edit','products.tax.view','products.tax.manage'];
function fixture({present=3,restricted=true,ready=true,installed=migrations,delivered=actions}={}){
 const calls=[];
 const db=table=>{calls.push(table);return {where(input){assert.deepEqual(input,{delivered:true,scope_kind:'organization'});return this;},whereIn(key,values){assert.deepEqual(values,table==='knex_migrations'?migrations:actions);return this;},async select(){return installed.map(name=>({name}));},async pluck(){return delivered;}};};
 db.raw=async()=>{calls.push('raw');return {rows:[calls.length===1?{present,restricted}:{ready}]};};return {db,calls};
}
test('pricing prefix readiness requires restricted schema, migrations, and delivered actions',async()=>{const f=fixture();assert.equal(await productPricingReady(f.db),true);assert.deepEqual(f.calls,['raw','raw','knex_migrations','identity_actions']);});
test('missing schema, elevated role, grants, migration or action fails closed',async()=>{for(const opts of [{present:2},{restricted:false},{ready:false},{installed:migrations.slice(0,1)},{delivered:actions.slice(0,6)}])assert.equal(await productPricingReady(fixture(opts).db),false);});
