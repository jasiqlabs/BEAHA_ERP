import test from 'node:test';
import assert from 'node:assert/strict';
import {cappedUses} from '../src/modules/discounts/discount-usage-count.ts';
test('uncapped coupon performs no count query',async()=>{assert.equal(await cappedUses({raw(){throw Error('unnecessary count');}},'unused',null),'0');});
test('capped coupon queries actual bounded committed usage with parameters',async()=>{const calls=[];const tx={raw:async(sql,args)=>{calls.push({sql,args});return {rows:[{uses:'1'}]};}};assert.equal(await cappedUses(tx,'coupon-id','1'),'1');assert.deepEqual(calls[0].args,['coupon-id','1']);assert.match(calls[0].sql,/WHERE coupon_id=\?::uuid LIMIT \?::bigint/);assert.match(calls[0].sql,/count\(\*\)::text/);});
test('database failure is propagated, never converted to zero usage',async()=>{await assert.rejects(cappedUses({raw:async()=>{throw Error('database unavailable');}},'coupon-id','1'),/database unavailable/);});
