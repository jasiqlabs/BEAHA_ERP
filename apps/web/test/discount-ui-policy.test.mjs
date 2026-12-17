import test from 'node:test';
import assert from 'node:assert/strict';
import {currentPageCounts,couponUsageMetrics} from '../src/modules/discounts/discount-ui-policy.ts';

test('directory counts are restricted to the supplied page, never inferred across pages',()=>{
 assert.equal(currentPageCounts(undefined),undefined);
 assert.deepEqual(currentPageCounts([]),{total:0,active:0,inactive:0,item:0,bill:0});
 assert.deepEqual(currentPageCounts([{active:true,application:'ITEM'},{active:false,application:'ITEM'},{active:true,application:'BILL'}]),{total:3,active:2,inactive:1,item:2,bill:1});
 assert.deepEqual(currentPageCounts([{active:true},{active:false}]),{total:2,active:1,inactive:1,item:0,bill:0});
});
test('remaining uses and progress derive only from exact authorized counts',()=>{
 assert.deepEqual(couponUsageMetrics('10','0',false),{usageLimit:'10',redeemed:'0',remaining:'10',progress:0});
 assert.deepEqual(couponUsageMetrics('10','3',false),{usageLimit:'10',redeemed:'3',remaining:'7',progress:3000});
 assert.deepEqual(couponUsageMetrics('10','10',false),{usageLimit:'10',redeemed:'10',remaining:'0',progress:10000});
 assert.equal(couponUsageMetrics('3','1',false).progress,3333);
 assert.equal(couponUsageMetrics('9223372036854775807','10000',false).remaining,'9223372036854765807');
});
test('unknown, capped or contradictory counts never produce a fabricated remaining count or progress',()=>{
 for(const args of [['100',undefined,false],['50000','10000',true],['5','6',false]]){
  const result=couponUsageMetrics(...args);
  assert.equal(result.remaining,undefined);assert.equal(result.progress,undefined);
 }
 assert.equal(couponUsageMetrics('50000','10000',true).redeemed,'10000+');
 assert.deepEqual(couponUsageMetrics(null,'0',false),{usageLimit:'Unlimited',redeemed:'0',remaining:'Unlimited',progress:undefined});
});
