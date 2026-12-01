import test from 'node:test';
import assert from 'node:assert/strict';
import {registerFilters,salesDetailBackPath} from '../src/modules/sales/sales-register-filter.ts';
const branch='10000000-0000-4000-8000-000000000001',customer='10000000-0000-4000-8000-000000000002';
const draft={scope:'all',from:'',to:'',invoice:'',mobile:'',canLookup:true};
test('intentional all-assigned-branches search is preserved',()=>{assert.deepEqual(registerFilters(draft),{ok:true,query:{branchIds:undefined,from:undefined,to:undefined,invoiceSearch:undefined,customerId:undefined}});});
test('resolved customer remains a mandatory filter with selected branch and dates',()=>{assert.deepEqual(registerFilters({...draft,scope:'branch',branchId:branch,from:'2026-11-01',to:'2026-11-29',invoice:' TEST/01 ',mobile:'9999999999',customerId:customer}),{ok:true,query:{branchIds:branch,from:'2026-11-01',to:'2026-11-29',invoiceSearch:'TEST/01',customerId:customer}});});
test('unresolved and denied customer filters cannot become a broad query',()=>{for(const d of [{...draft,mobile:'9999999999'},{...draft,mobile:'9999999999',canLookup:false,customerId:customer},{...draft,customerId:customer,canLookup:false}]){const r=registerFilters(d);assert.equal(r.ok,false);assert.equal('query' in r,false);}});
test('missing branch and invalid dates cannot become broad queries',()=>{for(const d of [{...draft,scope:'branch'},{...draft,from:'2026-11-29',to:'2026-11-01'}]){const r=registerFilters(d);assert.equal(r.ok,false);assert.equal('query' in r,false);}});
test('cleared customer number does not carry an old customer reference',()=>{const r=registerFilters({...draft,customerId:customer,mobile:'   '});assert.equal(r.ok,true);assert.equal(r.query.customerId,undefined);});

test('invoice and receipt detail back navigation never targets an unavailable feature',()=>{
 const pos=['sales.pos.view','sales.pos.quote','products.pricing.view','customers.lookup','locations.context'];
 const nav=[{path:'/sales',allowedActions:['sales.history.view','locations.context']},{path:'/pos',allowedActions:pos}];
 assert.equal(salesDetailBackPath(['sales.invoice.view'],nav),'/home');
 assert.equal(salesDetailBackPath(['sales.receipt.view','sales.history.view'],nav),'/home');
 assert.equal(salesDetailBackPath(['sales.history.view','locations.context'],nav),'/sales');
 assert.equal(salesDetailBackPath(pos,nav),'/pos');
 assert.equal(salesDetailBackPath(pos,[]),'/home');
 assert.equal(salesDetailBackPath(['sales.history.view','locations.context',...pos],nav),'/sales');
});
