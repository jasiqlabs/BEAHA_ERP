import test from 'node:test';
import assert from 'node:assert/strict';
import {customerReady} from '../src/modules/customers/customer-readiness.ts';
const migrations=['026_customers_identity.mjs','027_customers_lookup_rate.mjs','028_customers_create_actions.mjs','029_customers_edit_actions.mjs'];
const actions=['customers.view','customers.lookup','customers.create','customers.edit','customers.correct_mobile'];
function db(over={}){const f=table=>({where(){return this;},whereIn(){return this;},pluck:async()=>table==='knex_migrations'?(over.migrations??migrations):(over.actions??actions)});let n=0;f.raw=async()=>({rows:[n++===0?{present:4,restricted:true,...over.tables}:{ready:over.rights??true}]});return f;}
test('customer readiness needs all tables, restricted privileges, migration prefix and actions',async()=>{assert.equal(await customerReady(db()),true);for(const o of [{tables:{present:3}},{tables:{restricted:false}},{rights:false},{migrations:migrations.slice(1)},{actions:actions.slice(1)}])assert.equal(await customerReady(db(o)),false);});
