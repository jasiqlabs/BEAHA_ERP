import test from 'node:test';
import assert from 'node:assert/strict';
import {parseEstimateSaveInput,EstimateSaveInputError} from '../src/modules/estimates/estimate-save-input.ts';
const raw={quoteInput:{branchId:'fixture',lines:[]},reviewedFingerprint:'v1.1234567890123.'+'a'.repeat(64),requestKey:'ABCDEF00-0000-4000-8000-000000000001'};
test('BE15 save envelope accepts only reviewed request and stable key, edit adds current version',()=>{
 assert.deepEqual(parseEstimateSaveInput(raw,false),{...raw,requestKey:raw.requestKey.toLowerCase()});
 assert.equal(parseEstimateSaveInput({...raw,expectedVersion:'9223372036854775807'},true).expectedVersion,'9223372036854775807');
 for(const v of ['0','01','-1','9223372036854775808',1,null])assert.throws(()=>parseEstimateSaveInput({...raw,expectedVersion:v},true),e=>e instanceof EstimateSaveInputError&&e.field==='expectedVersion');
 assert.throws(()=>parseEstimateSaveInput({...raw,expectedVersion:'1'},false));
 assert.throws(()=>parseEstimateSaveInput(raw,true));
});
test('BE15 save envelope rejects forged totals, state, stock/payment effects and malformed review keys',()=>{
 for(const k of ['totalMinor','state','saleId','payments','couponCode','wallet','serialUnitRefs'])assert.throws(()=>parseEstimateSaveInput({...raw,[k]:'x'},false));
 for(const q of [null,[],new Date()])assert.throws(()=>parseEstimateSaveInput({...raw,quoteInput:q},false));
 for(const k of ['', 'x','v1.01.'+'a'.repeat(64),'v1.123.'+'A'.repeat(64)])assert.throws(()=>parseEstimateSaveInput({...raw,reviewedFingerprint:k},false));
 assert.throws(()=>parseEstimateSaveInput({...raw,requestKey:'bad'},false));
});
