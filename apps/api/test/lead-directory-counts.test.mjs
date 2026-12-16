import test from 'node:test';
import assert from 'node:assert/strict';
import {leadDirectoryCounts} from '../src/modules/leads/lead-service.ts';
test('authoritative scoped lead counts reconcile open and closed statuses and active appointments',()=>{
 const row={total:'9',open:'5',overdue:'1',today:'2',upcoming:'1',converted:'3',lost:'1'};assert.deepEqual(leadDirectoryCounts(row),{total:9,open:5,overdue:1,today:2,upcoming:1,converted:3,lost:1});
 for(const bad of [undefined,{...row,total:'10'},{...row,today:'6'},{...row,total:'9007199254740992'},{...row,lost:'-1'}])assert.throws(()=>leadDirectoryCounts(bad));
});
