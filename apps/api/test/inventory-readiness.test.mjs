import test from 'node:test';
import assert from 'node:assert/strict';
import {inventoryReady} from '../src/modules/inventory/inventory-readiness.ts';

const migrations=['030_inventory_stock.mjs','031_inventory_photo.mjs','032_inventory_inward_actions.mjs','033_inventory_outward_actions.mjs','034_inventory_serial_actions.mjs'];
const actions=['inventory.stock.view','inventory.movement.view','inventory.inward','inventory.serial.photo_upload','inventory.outward','inventory.serial.view','inventory.serial.lookup','inventory.serial.photo_view','inventory.serial.photo_edit'];

function db(over={}){
 const f=table=>({where(){return this;},whereIn(){return this;},pluck:async()=>table==='knex_migrations'?(over.migrations??migrations):(over.actions??actions)});
 let n=0;
 f.raw=async()=>({rows:[n++===0?{present:9,restricted:true,...over.tables}:{ready:over.rights??true}]});
 return f;
}

test('inventory readiness needs all tables, restricted privileges, migration prefix and actions',async()=>{
 assert.equal(await inventoryReady(db()),true);
 for(const o of [{tables:{present:8}},{tables:{restricted:false}},{rights:false},{migrations:migrations.slice(1)},{actions:actions.slice(1)}]){
  assert.equal(await inventoryReady(db(o)),false);
 }
});
