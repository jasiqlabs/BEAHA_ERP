import test from 'node:test';
import assert from 'node:assert/strict';
import {reconcileVerifiedQuote} from '../src/modules/purchases/purchase-quote-policy.ts';
// Synthetic verified result only: tests reconciliation, not statutory calculation or activation.
const line={lineRef:'fixture-line',classification:'GST',policyRef:'fixture-policy',policyVersion:'1',taxableMinor:'1123662',taxMinor:'202260',payableMinor:'1325922',components:[{label:'Component A',amountMinor:'101130'},{label:'Component B',amountMinor:'101130'}]};
const policy={state:'VERIFIED',scope:'REGISTRATION',policySnapshot:{fixture:true},lines:[line]};
test('supplier invoice remains exact paise; partial payment reconciles',()=>assert.deepEqual(reconcileVerifiedQuote(['fixture-line'],policy,['500000']),{payableMinor:'1325922',paidMinor:'500000',outstandingMinor:'825922',taxMinor:'202260'}));
test('reject excess payment, inconsistent taxes, missing or mismatched line',()=>{assert.throws(()=>reconcileVerifiedQuote(['fixture-line'],policy,['1325923']),/Payment exceeds/);assert.throws(()=>reconcileVerifiedQuote(['fixture-line'],{...policy,lines:[{...line,taxMinor:'202261'}]},[]),/do not reconcile/);assert.throws(()=>reconcileVerifiedQuote(['other'],policy,[]),/current purchase lines/);assert.throws(()=>reconcileVerifiedQuote(['fixture-line'],policy,['0']),/positive payment/);});
test('unpaid purchase and exact lawful synthetic no-tax result',()=>{const q={...policy,scope:'LOCATION',lines:[{...line,classification:'LAWFUL_NON_GST',taxableMinor:'12345',taxMinor:'0',payableMinor:'12345',components:[]}]};assert.deepEqual(reconcileVerifiedQuote(['fixture-line'],q,[]),{payableMinor:'12345',paidMinor:'0',outstandingMinor:'12345',taxMinor:'0'});});
