import test from 'node:test';
import assert from 'node:assert/strict';
import {planInvoiceEmail,claimInvoiceEmail,suppressInvoiceEmail,finishInvoiceEmail,MAX_EMAIL_ATTEMPTS} from '../src/modules/finance-do/finance-invoice-email-policy.ts';
const on={enabled:true,revision:'a'.repeat(64),recipientDigest:'b'.repeat(64),transportDigest:'c'.repeat(64)};
const off={enabled:false};
const pending=()=>planInvoiceEmail(on).intent;
test('OFF has no intent or recipient/transport dependency; ON requires verified binding',()=>{
 assert.deepEqual(planInvoiceEmail(off),{status:'NOT_REQUIRED'});
 for(const setting of [null,{enabled:true},{...on,recipientDigest:''},{...on,transportDigest:'invalid'},{...on,revision:1}])assert.deepEqual(planInvoiceEmail(setting),{status:'CONFIG_REQUIRED'});
 assert.deepEqual(pending(),{binding:{revision:on.revision,recipientDigest:on.recipientDigest,transportDigest:on.transportDigest},state:'PENDING',attempts:0});
});
test('claim requires exact current setting; disable or changed recipient/transport never sends',()=>{
 assert.equal(claimInvoiceEmail(pending(),off).intent.state,'SUPPRESSED');
 for(const setting of [null,{...on,revision:'d'.repeat(64)},{...on,recipientDigest:'d'.repeat(64)},{...on,transportDigest:'d'.repeat(64)}])assert.equal(claimInvoiceEmail(pending(),setting).intent.state,'REVIEW_REQUIRED');
});
test('claim once; acknowledged or unknown is never retried',()=>{
 const first=claimInvoiceEmail(pending(),on).intent;assert.equal(first.state,'IN_FLIGHT');assert.equal(first.attempts,1);
 assert.equal(claimInvoiceEmail(first,on).status,'UNCHANGED');
 for(const outcome of ['ACKNOWLEDGED','UNKNOWN']){const done=finishInvoiceEmail(first,1,outcome);assert.equal(done.state,outcome);assert.equal(claimInvoiceEmail(done,on).status,'UNCHANGED');assert.equal(suppressInvoiceEmail(done),done);}
});
test('only confirmed not sent can retry, with finite attempt bound and stale result ignored',()=>{
 let i=pending();for(let n=1;n<=MAX_EMAIL_ATTEMPTS;n++){const c=claimInvoiceEmail(i,on);assert.equal(c.status,'CLAIMED');assert.equal(c.intent.attempts,n);assert.equal(finishInvoiceEmail(c.intent,n-1,'ACKNOWLEDGED'),c.intent);i=finishInvoiceEmail(c.intent,n,'CONFIRMED_NOT_SENT');assert.equal(i.state,'FAILED_NOT_SENT');}assert.equal(claimInvoiceEmail(i,on).intent.state,'REVIEW_REQUIRED');
});
test('disable does not falsify in-flight results; suppressed work cannot revive',()=>{
 const i=claimInvoiceEmail(pending(),on).intent;assert.equal(suppressInvoiceEmail(i),i);assert.equal(finishInvoiceEmail(i,1,'ACKNOWLEDGED').state,'ACKNOWLEDGED');
 for(const v of [pending(),finishInvoiceEmail(i,1,'CONFIRMED_NOT_SENT')]){const s=suppressInvoiceEmail(v);assert.equal(s.state,'SUPPRESSED');assert.equal(claimInvoiceEmail(s,on).status,'UNCHANGED');}
});
test('invalid persisted attempt history fails closed',()=>{
 for(const attempts of [-1,0.5,Infinity,1])assert.equal(claimInvoiceEmail({...pending(),attempts},on).intent.state,'REVIEW_REQUIRED');
 assert.equal(claimInvoiceEmail({...pending(),state:'FAILED_NOT_SENT'},on).intent.state,'REVIEW_REQUIRED');
});
