import test from 'node:test';
import assert from 'node:assert/strict';
import {purchaseDraftReady} from '../src/modules/purchases/purchase-readiness.ts';

const migrations=['035_purchases_draft.mjs','036_purchases_draft_actions.mjs','037_purchases_completion.mjs','038_purchases_history_actions.mjs','113_verified_purchase_policy.mjs'];
const actions=["suppliers.lookup","suppliers.view","suppliers.create","suppliers.edit","suppliers.status","purchases.view","purchases.create","purchases.edit","purchases.cost_view","purchases.cost_enter","purchases.payment_record","purchases.complete","purchases.history"];

function db(over={}){
 const f=table=>({where(){return this;},whereIn(){return this;},pluck:async()=>table==='knex_migrations'?(over.migrations??migrations):(over.actions??actions)});
 let n=0;
 f.raw=async()=>({rows:[n++===0?{present:10,restricted:true,...over.tables}:{ready:over.rights??true}]});
 return f;
}

test('purchase readiness needs all tables, restricted privileges, migration prefix and actions',async()=>{
 assert.equal(await purchaseDraftReady(db()),true);
 for(const o of [{tables:{present:9}},{tables:{restricted:false}},{rights:false},{migrations:migrations.slice(1)},{actions:actions.slice(1)}]){
  assert.equal(await purchaseDraftReady(db(o)),false);
 }
});
