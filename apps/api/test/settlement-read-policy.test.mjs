import test from 'node:test';
import assert from 'node:assert/strict';
import {settlementDateRange,settlementAggregate,settlementDocumentSummary,settlementHistoryEvent,settlementHistoryOrdinal} from '../src/platform/settlement-read-policy.ts';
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

test('document settlement separates original issue, later settlements and current due',()=>{
 const invoice={payable_minor:'3000000',paid_minor:'2000000',later_net:'600000',settled:'2600000',due:'400000',expected_minor:'0',review_required:false};
 assert.deepEqual(settlementDocumentSummary(invoice,'sales'),{state:'AVAILABLE',issuePayableMinor:'3000000',issuePaidMinor:'2000000',laterNetMinor:'600000',currentSettledMinor:'2600000',currentOutstandingMinor:'400000',allowedActions:['sales.settlement.view']});
 const finance={...invoice,payable_minor:'5000000',paid_minor:'800000',later_net:'0',settled:'800000',due:'200000',expected_minor:'4000000'};
 assert.equal(settlementDocumentSummary(finance,'sales').expectedFinanceMinor,'4000000');
 assert.throws(()=>settlementDocumentSummary(finance,'purchases'));
 const review=settlementDocumentSummary({...finance,review_required:true},'sales');
 assert.equal(review.state,'REVIEW_REQUIRED');
 assert.equal(Object.hasOwn(review,'currentOutstandingMinor'),false);
 assert.equal(Object.hasOwn(review,'expectedFinanceMinor'),false);
 for(const changes of [{settled:'2600001'},{due:'399999'},{later_net:'-1'},{paid_minor:'3000001'}])assert.throws(()=>settlementDocumentSummary({...invoice,...changes},'sales'));
});
test('aggregate requires exact conservation including noncash expected finance',()=>{
 assert.throws(()=>settlementAggregate({...row,due_minor:'1999999'},'2026-12-17'));
 assert.equal(settlementAggregate({...row,billed_minor:'6000000',expected_minor:'1000000'},'2026-12-17').state,'AVAILABLE');
 assert.throws(()=>settlementAggregate({...row,expected_minor:'1'},'2026-12-17'));
});

test('later event history returns only validated immutable amounts, not source ordering metadata',()=>{
 const event={id:command.requestKey,kind:'RECORD',display:'Receipt 01',amountMinor:'600000',beforeOutstandingMinor:'1000000',afterOutstandingMinor:'400000',recordedAt:'2026-12-17T10:20:30.000000Z',mode:'CASH',ordinal:'3'};
 const projected=settlementHistoryEvent(event);
 assert.equal(projected.afterOutstandingMinor,'400000');
 assert.equal(Object.hasOwn(projected,'ordinal'),false);
 assert.equal(settlementHistoryEvent({...event,kind:'REVERSE',beforeOutstandingMinor:'400000',afterOutstandingMinor:'1000000'}).kind,'REVERSE');
 for(const changes of [{mode:'WALLET'},{amountMinor:'0'},{afterOutstandingMinor:'400001'},{ordinal:'0'},{recordedAt:'unknown'}])assert.throws(()=>settlementHistoryEvent({...event,...changes}));
 assert.equal(settlementHistoryOrdinal('3'),'3');
 for(const cursor of ['0','01','-1','9223372036854775808'])assert.throws(()=>settlementHistoryOrdinal(cursor));
});
