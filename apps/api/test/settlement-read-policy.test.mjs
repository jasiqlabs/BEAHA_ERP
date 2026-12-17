import test from 'node:test';
import assert from 'node:assert/strict';
import {settlementDateRange,settlementAggregate} from '../src/platform/settlement-read-policy.ts';
import {parseLaterPurchasePayment,reconcilePurchaseIssue,reviewOrdinaryPurchasePayment,PurchaseSettlementInputError} from '../src/modules/purchases/purchase-settlement-policy.ts';
import {SettlementMoneyError} from '../src/platform/settlement-money.ts';
const now=new Date('2026-12-17T19:00:00Z');
test('as-of and period boundaries use India business dates, including midnight UTC offset',()=>{
 assert.equal(settlementDateRange(undefined,undefined,now).asOf,'2026-12-18');
 const range=settlementDateRange('2026-12-17','2026-12-01',now);
 assert.equal(range.endExclusive,'2026-12-17T18:30:00.000Z');
 assert.equal(range.startInclusive,'2026-11-30T18:30:00.000Z');
 for(const invalid of ['2026-02-30','2026-12-19','2026-12-17\n','0000-01-01'])assert.throws(()=>settlementDateRange(invalid,undefined,now));
 assert.throws(()=>settlementDateRange('2026-12-17','2026-12-18',now));
});
const row={invoice_count:'2',unresolved_count:'0',billed_minor:'5000000',settled_minor:'3000000',due_minor:'2000000',pending_count:'1'};
test('aggregate returns exact scoped totals and does not fabricate zero for uncertain history',()=>{
 assert.deepEqual(settlementAggregate(row,'2026-12-17'),{invoiceCount:'2',billedMinor:'5000000',asOf:'2026-12-17',unresolvedCount:'0',state:'AVAILABLE',settledMinor:'3000000',outstandingMinor:'2000000',pendingInvoiceCount:'1'});
 const missing=settlementAggregate({...row,unresolved_count:'1',settled_minor:null,due_minor:null,pending_count:null},'2026-12-17');
 assert.equal(missing.state,'REVIEW_REQUIRED');assert.equal(Object.hasOwn(missing,'outstandingMinor'),false);
 for(const bad of [{due_minor:'-1'},{due_minor:'2000001'},{pending_count:'3'},{external_minor:'3000001'},{unresolved_count:'3'}])assert.throws(()=>settlementAggregate({...row,...bad},'2026-12-17'));
});
const issue={payableMinor:'50000000',paidMinor:'20000000',recordedPaymentMinor:'20000000',paymentCount:'1',maxOrdinal:'1'};
const command={requestKey:'10000000-0000-4000-8000-000000000001',amountMinor:'10000000',mode:'UPI',reference:'bank-reference'};
test('supplier source reconciles original free-text payments without inventing mode classification',()=>{
 assert.equal(reconcilePurchaseIssue(issue).partyOutstandingMinor,'30000000');
 const result=reviewOrdinaryPurchasePayment(issue,{hasCommittedReturn:false,laterNetMinor:'0'},command);
 assert.equal(result.after.partyOutstandingMinor,'20000000');assert.equal(result.after.issuePaidMinor,'20000000');
 assert.throws(()=>reconcilePurchaseIssue({...issue,recordedPaymentMinor:'19999999'}),SettlementMoneyError);
 assert.throws(()=>reconcilePurchaseIssue({...issue,maxOrdinal:'2'}),SettlementMoneyError);
 assert.throws(()=>reviewOrdinaryPurchasePayment(issue,{hasCommittedReturn:true,laterNetMinor:'0'},command),SettlementMoneyError);
 assert.throws(()=>reviewOrdinaryPurchasePayment(issue,{hasCommittedReturn:false,laterNetMinor:'25000000'},command),SettlementMoneyError);
});
test('supplier command rejects protected fields, unapproved modes, malformed money',()=>{
 assert.deepEqual(parseLaterPurchasePayment(command),command);
 for(const change of [{mode:'BANK_TRANSFER'},{mode:'WALLET'},{amountMinor:'0'},{amountMinor:'100\n'},{amountMinor:'01'},{supplierId:'x'},{locationId:'x'},{receiptDisplay:'x'}])assert.throws(()=>parseLaterPurchasePayment({...command,...change}),PurchaseSettlementInputError);
});
