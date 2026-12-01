import test from 'node:test';
import assert from 'node:assert/strict';
import {matchesReturnReceipt} from '../../web/src/modules/sales-returns/return-receipt.ts';
const result={state:'CONFIRMED',returnRef:'10000000-0000-4000-8000-000000000001',returnNumber:'12',originalInvoiceDisplay:'INV-1',completedAt:'2026-11-30T00:00:00.000Z',totalMinor:'80000',refundMinor:'30000',creditMinor:'50000'};
const expected={invoiceDisplay:'INV-1',totalMinor:'80000',settlement:[{kind:'RECORDED_REFUND',amountMinor:'30000'},{kind:'INTERNAL_STORE_CREDIT',amountMinor:'50000'}]};
test('direct or recovered matching receipt is accepted',()=>assert.equal(matchesReturnReceipt(result,expected),true));
test('wrong invoice, total or settlement is rejected even if the receipt is internally balanced',()=>{for(const patch of [{originalInvoiceDisplay:'INV-2'},{totalMinor:'80001'},{refundMinor:'29999',creditMinor:'50001'},{creditMinor:'49999'}])assert.equal(matchesReturnReceipt({...result,...patch},expected),false);});
test('zero settlement and multiple same-kind entries reconcile exactly',()=>{assert.equal(matchesReturnReceipt({...result,refundMinor:'0',creditMinor:'0'},{...expected,settlement:[]}),true);assert.equal(matchesReturnReceipt(result,{...expected,settlement:[{kind:'RECORDED_REFUND',amountMinor:'10000'},{kind:'RECORDED_REFUND',amountMinor:'20000'},{kind:'INTERNAL_STORE_CREDIT',amountMinor:'50000'}]}),true);});
