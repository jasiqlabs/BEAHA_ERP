import test from 'node:test';import assert from 'node:assert/strict';
import {parseSaleQuote} from '../src/modules/sales/sales-quote-input.ts';
import {issueQuoteReview,matchesQuoteReview,reviewPayments,unpaidReviewIssue} from '../src/modules/sales/sales-quote-review.ts';
const ref=n=>`10000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const input=parseSaleQuote({branchId:ref(1),customerId:ref(2),lines:[{lineKey:'l1',skuId:ref(3),unitId:ref(4),qty:'1'}],deliveryRequired:false,payments:[]});
const c={actorId:ref(5),roleId:ref(6),branchId:ref(1),input,factsDigest:'a'.repeat(64)},key=Buffer.alloc(32,1),now=1760000000000;
test('signed review is bound to full canonical input, actor and current owner facts',()=>{
 const {fingerprint}=issueQuoteReview(c,now,key);assert.equal(matchesQuoteReview(fingerprint,c,now,key),true);
 for(const change of [{actorId:ref(7)},{roleId:ref(7)},{branchId:ref(7)},{factsDigest:'b'.repeat(64)},{input:{...input,lines:[{...input.lines[0],qty:'2'}]}},{input:{...input,payments:[{mode:'CASH',amountMinor:'1'}]}},{input:{...input,placeOfSupplyCode:'27'}},{input:{...input,deliveryRequired:true,deliveryDetails:{typeId:ref(8),date:'2026-11-28',address:'Synthetic address'}}}])assert.equal(matchesQuoteReview(fingerprint,{...c,...change},now,key),false);
 assert.equal(matchesQuoteReview(fingerprint,c,now,Buffer.alloc(32,2)),false);
});
test('review expires at five minutes and malformed or modified tokens fail closed',()=>{const {fingerprint}=issueQuoteReview(c,now,key);assert.equal(matchesQuoteReview(fingerprint,c,now+299999,key),true);assert.equal(matchesQuoteReview(fingerprint,c,now+300000,key),false);for(const x of [null,'',fingerprint+'a',fingerprint.replace(String(now+300000),String(now+600000)),fingerprint.slice(0,-1)+'z'])assert.equal(matchesQuoteReview(x,c,now,key),false);});
test('payment conservation and one wallet debit, no permission or policy bypass',()=>{const p=[{mode:'CASH',amountMinor:'3000'},{mode:'WALLET',amountMinor:'2000'}];assert.deepEqual(reviewPayments('10000',p,true,false),{payableMinor:'10000',paidMinor:'5000',outstandingMinor:'5000',walletDebitMinor:'2000'});assert.throws(()=>reviewPayments('10000',p,false,false));assert.throws(()=>reviewPayments('4000',p,true,false));assert.throws(()=>reviewPayments('10000',[],true,false));assert.equal(reviewPayments('10000',[],false,true).outstandingMinor,'10000');assert.throws(()=>reviewPayments('10000',[{mode:'FINANCE',amountMinor:'1'}],true,true));});

test('review retains amounts but blocks completion when unpaid is forbidden',()=>{assert.equal(unpaidReviewIssue('10000','0',false),'Record a payment before completing this bill.');assert.equal(unpaidReviewIssue('10000','3000',false),null);assert.equal(unpaidReviewIssue('10000','0',true),null);assert.equal(unpaidReviewIssue('0','0',false),null);assert.throws(()=>unpaidReviewIssue('invalid','0',false));});
