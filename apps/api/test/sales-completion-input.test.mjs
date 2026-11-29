import test from 'node:test';
import assert from 'node:assert/strict';
import {parseSaleCompletion} from '../src/modules/sales/sales-completion-input.ts';
const id=n=>`10000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const quoteInput={branchId:id(1),customerId:id(2),lines:[{lineKey:'one',skuId:id(3),unitId:id(4),qty:'1.00',serialUnitRefs:[]}],deliveryRequired:false,payments:[]};
const x={quoteInput,reviewedFingerprint:'v1.1760000300000.'+'a'.repeat(64),requestKey:id(5)};
test('completion accepts only canonical quote, original key and opaque signed review',()=>{assert.equal(parseSaleCompletion(x).quoteInput.lines[0].qty,'1');assert.equal(parseSaleCompletion(x).requestKey,x.requestKey);assert.equal(parseSaleCompletion(x).reviewedFingerprint,x.reviewedFingerprint);});
test('caller cannot supply invoice, payment total, status, tax, or source authority',()=>{for(const y of [{...x,invoiceDisplay:'TEST/1'},{...x,payableMinor:'1'},{...x,status:'COMPLETED'},{...x,sourceContext:{}},{...x,quoteInput:{...quoteInput,taxMinor:'0'}},{...x,quoteInput:{...quoteInput,payments:[{mode:'FINANCE',amountMinor:'100'}]}}])assert.throws(()=>parseSaleCompletion(y));});
test('missing or malformed request identity or review is rejected before owner work',()=>{for(const y of [null,{}, {...x,requestKey:'x'},{...x,reviewedFingerprint:'x'},{...x,reviewedFingerprint:undefined},{...x,requestKey:undefined}])assert.throws(()=>parseSaleCompletion(y));});
