import test from 'node:test';
import assert from 'node:assert/strict';
import {salesReturnReady} from '../src/modules/sales-returns/return-readiness.ts';
const migrations=['090_sales_returns_eligibility.mjs','091_sales_returns_review_actions.mjs','092_sales_returns_verified_authority.mjs','093_sales_returns_completion_aggregate.mjs','094_sales_returns_posting_authority.mjs','095_sales_returns_history_action.mjs','103_sales_returns_reconcile_authority.mjs'];
const actions=['sales_returns.view','sales_returns.lookup','sales_returns.quote','sales_returns.complete','sales_returns.refund_record','sales_returns.credit_record','sales_returns.history'];
const tables=['sales_returns_document','sales_returns_line','sales_returns_settlement','sales_returns_operation','sales_returns_audit','sales_returns_verified_authority','sales_returns_posting_authority'];
const triggers=['sales_returns_document_protect','sales_returns_line_protect','sales_returns_settlement_protect','sales_returns_operation_protect','sales_returns_audit_protect','sales_returns_reconciled','sales_returns_verified_authority_guard','sales_returns_posting_authority_guard'];
function fixture(over={}){
 const calls=[];
 const db=table=>({where(v){assert.deepEqual(v,{module_key:'sales_returns',delivered:true,scope_kind:'location'});return this;},whereIn(column,values){assert.deepEqual(values,table==='knex_migrations'?migrations:actions);return this;},pluck:async()=>over.migrations??migrations,select:async()=>(over.actions??actions).map(action_key=>({action_key}))});
 db.raw=async(sql,args)=>{calls.push(sql);if(sql.includes('FROM pg_tables')){assert.deepEqual(args,[tables]);return {rows:[{present:7,restricted:true,...over.tables}]};}if(sql.includes('FROM information_schema.columns')){assert.deepEqual(args,[tables]);assert.match(sql,/sales_returns_verified_authority.*sales_returns_posting_authority/);assert.match(sql,/assembly_state/);return {rows:[{restricted:over.permissions??true}]};}if(sql.includes('has_sequence_privilege'))return {rows:[{allowed:over.grants??true}]};if(sql.includes('FROM pg_trigger')){assert.deepEqual(args,[triggers,tables]);return {rows:[{present:over.triggers??8}]};}throw new Error('Unexpected catalog query');};
 return {db,calls};
}
test('completed sales return schema can be ready with narrow write grants and all current guards',async()=>{const {db,calls}=fixture();assert.equal(await salesReturnReady(db),true);assert.equal(calls.length,4);});
test('read-only prefix or missing posting/history migration cannot be ready',async()=>{for(const installed of [migrations.slice(0,2),migrations.filter(m=>!m.startsWith('094')),migrations.slice(0,-1)]){const {db,calls}=fixture({migrations:installed});assert.equal(await salesReturnReady(db),false);assert.equal(calls.length,0);}});
test('missing tables, broad write grants, unauthorized authority updates or missing assembly grants fail closed',async()=>{for(const over of [{tables:{present:6}},{tables:{restricted:false}},{permissions:false},{grants:false}])assert.equal(await salesReturnReady(fixture(over).db),false);});
test('missing current guard or action prevents readiness',async()=>{assert.equal(await salesReturnReady(fixture({triggers:7}).db),false);for(const action of actions)assert.equal(await salesReturnReady(fixture({actions:actions.filter(a=>a!==action)}).db),false);});
