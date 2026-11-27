import test from 'node:test';
import assert from 'node:assert/strict';
import {checkObligations} from '../src/modules/locations/location-obligations.ts';
test('no delivered obligation owners permits current standalone check',async()=>{assert.equal(await checkObligations('A',{},[]),'CLEAR');});
test('every delivered owner must clear',async()=>{const tx={marker:1};assert.equal(await checkObligations('A',tx,[async(id,t)=>{assert.equal(id,'A');assert.equal(t,tx);return 'CLEAR';},async()=> 'CLEAR']),'CLEAR');});
test('outstanding obligation blocks',async()=>{assert.equal(await checkObligations('A',{},[async()=> 'CLEAR',async()=> 'BLOCKED']),'BLOCKED');});
test('unknown or failed delivered checker fails closed',async()=>{assert.equal(await checkObligations('A',{},[async()=> 'UNKNOWN']),'UNKNOWN');assert.equal(await checkObligations('A',{},[async()=>{throw Error('offline');}]),'UNKNOWN');});
