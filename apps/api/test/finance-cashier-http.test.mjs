import test from 'node:test';
import assert from 'node:assert/strict';
import {cashierDirectoryResponse,cashierLookupResponse} from '../src/modules/finance-do/finance-cashier-http.ts';
const id=n=>`10000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const fields={doNumber:'000-A',netDisbursement:'15184.077',financedAmount:null,lenderDownPayment:'3162.00',collectedDownPayment:null,totalDownPayment:null,deductions:null,applicationReference:null,loanReference:null,validityText:null,issueDate:null};
const evidence={status:'EVIDENCE_RECORDED',evidenceId:id(1),expiresAt:'2026-11-29T08:30:00.000Z',fields};
const unavailable={status:'LOOKUP_UNAVAILABLE'};
test('directory returns only eligible display identities and opaque continuation',()=>{
 assert.deepEqual(cashierDirectoryResponse({status:'AVAILABLE',items:[{id:id(1),name:'Example Finance',sender:'private@example.invalid',policyRevision:'private'}],nextCursor:id(2),mailboxRef:'private'}),{status:'AVAILABLE',items:[{id:id(1),name:'Example Finance'}],nextCursor:id(2)});
 assert.deepEqual(cashierDirectoryResponse({status:'AVAILABLE',items:[],nextCursor:id(2)}),{status:'AVAILABLE',items:[],nextCursor:id(2)});
});
test('malformed directory fails closed, never returns partial names',()=>{
 for(const raw of [null,{status:'AVAILABLE',items:[{id:id(1),name:'Valid'},{id:id(2),name:'Bad\nName'}],nextCursor:null},{status:'AVAILABLE',items:[{id:id(1),name:'One'},{id:id(1),name:'Two'}],nextCursor:null},{status:'AVAILABLE',items:[],nextCursor:'secret'},{status:'AVAILABLE',items:Array.from({length:51},(_,i)=>({id:id(i+1),name:'Example'})),nextCursor:null}])assert.deepEqual(cashierDirectoryResponse(raw),unavailable);
 assert.deepEqual(cashierDirectoryResponse({status:'INVALID_INPUT',extra:'secret'}),{status:'INVALID_INPUT'});
});
test('durable evidence preserves exact decimal scale and strips all protected metadata',()=>{
 assert.deepEqual(cashierLookupResponse({...evidence,messageRef:'private',providerRevision:'private',sourceProof:{documentDigest:'private'},fields:{...fields,customerMobile:'private',deviceIMEI:'private',sender:'private'}}),evidence);
});
test('no malformed or incomplete result can become successful evidence',()=>{
 for(const raw of [{...evidence,evidenceId:'private'},{...evidence,expiresAt:'bad'},{...evidence,expiresAt:'2026-11-29'},{...evidence,fields:{...fields,netDisbursement:null}},{...evidence,fields:{...fields,netDisbursement:15184.077}},{...evidence,fields:{...fields,netDisbursement:'1e5'}},{...evidence,fields:{...fields,issueDate:undefined}},{...evidence,fields:{...fields,doNumber:'bad\nvalue'}}])assert.deepEqual(cashierLookupResponse(raw),unavailable);
});
test('all existing actionable failures retain status and discard arbitrary data',()=>{
 for(const status of ['INVALID_INPUT','LOOKUP_UNAVAILABLE','CONFIG_REQUIRED','LOOKUP_PENDING','NO_MATCH','AMBIGUOUS','UNSUPPORTED_FORMAT','STALE_QUOTE','STALE_REVIEW','EXPIRED','IDENTITY_MISMATCH','CONTEXT_REQUIRED','REQUEST_CONFLICT'])assert.deepEqual(cashierLookupResponse({status,raw:'private',fields}),{status});
});
test('internal candidate and unknown status never cross cashier boundary',()=>{
 for(const status of ['MATCHED_CANDIDATE','EVIDENCE_READY','VALID','PAID','UNKNOWN'])assert.deepEqual(cashierLookupResponse({status,fields}),unavailable);
});
