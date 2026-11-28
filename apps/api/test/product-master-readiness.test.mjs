import test from 'node:test';
import assert from 'node:assert/strict';
import {productMasterReady} from '../src/modules/products/product-master-readiness.ts';
// Decision logic only; SQL and actual roles are separately tested.
const migrations=['020_products_master.mjs','021_products_image.mjs','022_products_master_actions.mjs'];
const actions=['products.master.view','products.master.create','products.master.edit','products.master.status','products.image.upload','products.image.view'];
function fixture({present=12,restricted=true,ready=true,installed=migrations,delivered=actions}={}){
 const calls=[];
 const db=table=>{calls.push(table);return {where(input){assert.deepEqual(input,{delivered:true,scope_kind:'organization'});return this;},whereIn(key,values){assert.deepEqual(values,table==='knex_migrations'?migrations:actions);return this;},async select(){return installed.map(name=>({name}));},async pluck(){return delivered;}};};
 db.raw=async()=>{calls.push('raw');return {rows:[calls.length===1?{present,restricted}:{ready}]};};return {db,calls};
}
test('product prefix requires tables, restricted privileges, migration receipts and six org actions',async()=>{const f=fixture();assert.equal(await productMasterReady(f.db),true);assert.deepEqual(f.calls,['raw','raw','knex_migrations','identity_actions']);});
test('missing schema or elevated role fails before privilege/migration checks',async()=>{for(const opts of [{present:11},{restricted:false}]){const f=fixture(opts);assert.equal(await productMasterReady(f.db),false);assert.deepEqual(f.calls,['raw']);}});
test('missing permissions, migration or action fails closed',async()=>{for(const opts of [{ready:false},{installed:migrations.slice(0,2)},{delivered:actions.slice(0,5)}])assert.equal(await productMasterReady(fixture(opts).db),false);});
