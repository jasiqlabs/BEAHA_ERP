import test from 'node:test';
import assert from 'node:assert/strict';
import {stockTransfersReady} from '../src/modules/stock-transfers/transfer-readiness.ts';

const migrations=['044_stock_transfers.mjs','045_stock_transfers_dispatch_actions.mjs','046_stock_transfers_receive_action.mjs','047_stock_transfers_history_action.mjs','087_stock_transfers_four_directions.mjs'];
const actions=['stock_transfers.view','stock_transfers.create','stock_transfers.edit','stock_transfers.dispatch','stock_transfers.receive','stock_transfers.history'];
function fixture(over={}){
 const calls=[];
 const db=table=>({where(q){calls.push(q);return this;},whereIn(k,v){calls.push([k,v]);return this;},pluck:async()=>table==='knex_migrations'?(over.migrations??migrations):(over.actions??actions)});
 let query=0;
 db.raw=async(sql,args)=>{calls.push({sql,args});return {rows:[query++===0?{present:5,restricted:true,...over.tables}:{ready:over.rights??true}]};};
 return {db,calls};
}
test('US003 readiness requires exact delivered transfer prefix and least privilege',async()=>{
 const {db,calls}=fixture();
 assert.equal(await stockTransfersReady(db),true);
 assert.deepEqual(calls[0].args,[['stock_transfers_document','stock_transfers_line','stock_transfers_unit','stock_transfers_operation','stock_transfers_history']]);
 assert.deepEqual(calls[1].args,[['stock_transfers_operation','stock_transfers_history']]);
 assert.match(calls[1].sql,/has_column_privilege\('public.stock_transfers_document','receive_at','UPDATE'\)/);
 assert.deepEqual(calls.at(-1),['action_key',actions]);
 assert.ok(actions.includes('stock_transfers.receive'));assert.ok(actions.includes('stock_transfers.history'));
});
test('US003 readiness denies missing table or unrestricted table ownership',async()=>{
 for(const tables of [{present:4},{restricted:false}])assert.equal(await stockTransfersReady(fixture({tables}).db),false);
});
test('US003 readiness denies missing or excessive required privileges',async()=>{
 assert.equal(await stockTransfersReady(fixture({rights:false}).db),false);
});
test('US003 readiness denies missing migration or delivered action',async()=>{
 for(const migration of migrations)assert.equal(await stockTransfersReady(fixture({migrations:migrations.filter(m=>m!==migration)}).db),false);
 for(const action of actions)assert.equal(await stockTransfersReady(fixture({actions:actions.filter(a=>a!==action)}).db),false);
});
