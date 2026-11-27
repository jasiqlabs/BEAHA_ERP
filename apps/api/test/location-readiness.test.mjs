import test from 'node:test';
import assert from 'node:assert/strict';
import {locationReady} from '../src/modules/locations/location-readiness.ts';
// US-001-QA08: actual readiness decision logic, not PostgreSQL catalog execution.
const names=['007_locations_master.mjs','008_locations_master_actions.mjs','009_locations_scope_actions.mjs','010_locations_lifecycle_actions.mjs'];
function fixture({present=6,restricted=true,ready=true,installed=names}={}){
 const calls=[];
 const db=table=>{calls.push(table);assert.equal(table,'knex_migrations');return {whereIn(column,values){assert.equal(column,'name');assert.deepEqual(values,names);return {async select(){return installed.map(name=>({name}));}};}};};
 db.raw=async(sql)=>{calls.push('raw');return {rows:[calls.length===1?{present,restricted}:{ready}]};};
 return {db,calls};
}
test('location readiness requires all six restricted tables, privileges and four migration receipts',async()=>{const f=fixture();assert.equal(await locationReady(f.db),true);assert.deepEqual(f.calls,['raw','raw','knex_migrations']);});
test('missing table or unrestricted role stops before privilege/migration queries',async()=>{for(const input of [{present:5},{restricted:false}]){const f=fixture(input);assert.equal(await locationReady(f.db),false);assert.deepEqual(f.calls,['raw']);}});
test('unsafe audit/operation or missing application privileges never report ready',async()=>{const f=fixture({ready:false});assert.equal(await locationReady(f.db),false);assert.deepEqual(f.calls,['raw','raw']);});
test('missing delivered migration receipt never reports ready',async()=>{for(const name of names){const f=fixture({installed:names.filter(n=>n!==name)});assert.equal(await locationReady(f.db),false);}});
