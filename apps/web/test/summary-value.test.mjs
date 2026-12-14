import test from 'node:test';
import assert from 'node:assert/strict';
import {summaryValue} from '../src/shared/summary-value.ts';

test('missing and loading summaries never look like confirmed zero',()=>{
 assert.equal(summaryValue(undefined,false),'—');
 assert.equal(summaryValue(0,true),'—');
 assert.equal(summaryValue('₹65,000.00',true),'—');
 assert.equal(summaryValue(0,false),'0');
});
test('counts retain Indian grouping and financial totals retain exact formatted text',()=>{
 assert.equal(summaryValue(1234567,false),'12,34,567');
 assert.equal(summaryValue('₹0.00',false),'₹0.00');
 assert.equal(summaryValue('₹1,84,46,74,40,73,70,95,516.14',false),'₹1,84,46,74,40,73,70,95,516.14');
});
