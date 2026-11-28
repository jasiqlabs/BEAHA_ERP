import test from 'node:test';
import assert from 'node:assert/strict';
import {distinctScanCandidates,scanState} from '../src/modules/sales/sales-search-policy.ts';
test('two identifiers of one physical unit resolve to a single canonical candidate',()=>{const rows=distinctScanCandidates([{skuId:'sku',unitRef:'physical'},{skuId:'sku',unitRef:'physical'}]);assert.equal(rows.length,1);assert.equal(scanState(rows),'MATCH');});
test('same serial on different products or distinct physical items remains ambiguous',()=>{const rows=distinctScanCandidates([{skuId:'a',unitRef:'x'},{skuId:'b',unitRef:'y'},{skuId:'a',unitRef:'z'}]);assert.equal(rows.length,3);assert.equal(scanState(rows),'CHOOSE');});
test('barcode and physical match remain explicit alternatives',()=>{const rows=distinctScanCandidates([{skuId:'a'},{skuId:'a',unitRef:'x'}]);assert.equal(scanState(rows),'CHOOSE');});
test('no match and truncated results cannot be treated as unique',()=>{assert.equal(scanState([]),'NO_MATCH');assert.equal(scanState([{skuId:'a'}],true),'CHOOSE');});
