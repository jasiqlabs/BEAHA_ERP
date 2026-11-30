import test from 'node:test';
import assert from 'node:assert/strict';
import {locationReady} from '../src/modules/locations/location-readiness.ts';
// US-001-QA08: actual readiness decision logic, not PostgreSQL catalog execution.
const names=['007_locations_master.mjs','008_locations_master_actions.mjs','009_locations_scope_actions.mjs','010_locations_lifecycle_actions.mjs'];
const enhancement='086_locations_associations.mjs';
function fixture({present=6,restricted=true,ready=true,installed=names,associationPresent=true,associationReady=true}={}){
 const calls=[],sqlCalls=[];
 const db=table=>{calls.push(table);assert.equal(table,'knex_migrations');return {whereIn(column,values){assert.equal(column,'name');assert.deepEqual(values,[...names,enhancement]);return {async select(){return installed.map(name=>({name}));}};}};};
 db.raw=async(sql)=>{sqlCalls.push(sql);calls.push('raw');return {rows:[calls.length===1?{present,restricted}:calls.length===2?{ready}:calls.length===4?{present:associationPresent}:{ready:associationReady}]};};
 return {db,calls,sqlCalls};
}
test('location readiness requires all six restricted tables, privileges and four migration receipts',async()=>{const f=fixture();assert.equal(await locationReady(f.db),true);assert.deepEqual(f.calls,['raw','raw','knex_migrations']);});
test('missing table or unrestricted role stops before privilege/migration queries',async()=>{for(const input of [{present:5},{restricted:false}]){const f=fixture(input);assert.equal(await locationReady(f.db),false);assert.deepEqual(f.calls,['raw']);}});
test('unsafe audit/operation or missing application privileges never report ready',async()=>{const f=fixture({ready:false});assert.equal(await locationReady(f.db),false);assert.deepEqual(f.calls,['raw','raw']);});
test('missing delivered migration receipt never reports ready',async()=>{for(const name of names){const f=fixture({installed:names.filter(n=>n!==name)});assert.equal(await locationReady(f.db),false);}});
test('BW01 installed association schema requires restricted effective privileges',async()=>{
 const installed=[...names,enhancement];
 const valid=fixture({installed});assert.equal(await locationReady(valid.db),true);assert.deepEqual(valid.calls,['raw','raw','knex_migrations','raw','raw']);
 const absent=fixture({installed,associationPresent:false});assert.equal(await locationReady(absent.db),false);
 const unsafe=fixture({installed,associationReady:false});assert.equal(await locationReady(unsafe.db),false);
});

test('BW01 enhanced readiness requires linked insert and denies forged type column rights',async()=>{const f=fixture({installed:[...names,enhancement]});assert.equal(await locationReady(f.db),true);const sql=f.sqlCalls.at(-1);assert.match(sql,/has_column_privilege\('public.locations_warehouse_association','linked','INSERT'\)/);for(const column of ['branch_type','warehouse_type'])for(const action of ['INSERT','UPDATE'])assert.ok(sql.includes("NOT has_column_privilege('public.locations_warehouse_association','"+column+"','"+action+"')"));});
