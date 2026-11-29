import test from 'node:test';import assert from 'node:assert/strict';
import {parseFinanceReview} from '../src/modules/finance-do/finance-cashier-response.ts';
const evidenceId='10000000-0000-4000-8000-000000000001',expiresAt='2026-11-29T10:00:00.000Z',now=Date.parse(expiresAt)-1000;
const evidence={status:'EVIDENCE_RECORDED',evidenceId,expiresAt,fields:{netDisbursement:'15184.077'}};
const ready={status:'REVIEW_READY',evidenceId,expiresAt,payableMinor:'1884800',rawNetDisbursement:'15184.077',rawCustomerDownPayment:'3663.923',expectedFinanceMinor:'1518408',customerDownPaymentDueMinor:'366392',proposedCustomerPaymentMinor:'316200',remainingCustomerDownPaymentMinor:'50192'};
const parse=v=>parseFinanceReview(v,evidence,'1884800','316200',now);
test('current review exact source and proposed payment values are accepted',()=>assert.deepEqual(parse(ready),ready));
test('changed evidence, expiry, payable, source amount, proposed payment or totals rejected',()=>{for(const patch of [{evidenceId:'10000000-0000-4000-8000-000000000002'},{expiresAt:'2026-11-29T10:01:00.000Z'},{payableMinor:'1884801'},{rawNetDisbursement:'15184.08'},{rawCustomerDownPayment:'3663.924'},{proposedCustomerPaymentMinor:'316201'},{expectedFinanceMinor:'1518409'},{remainingCustomerDownPaymentMinor:'50193'},{policyRevision:'private'}])assert.throws(()=>parse({...ready,...patch}));});
test('expired evidence and known failure never appear as ready',()=>{assert.deepEqual(parseFinanceReview(ready,evidence,'1884800','316200',Date.parse(expiresAt)),{status:'STALE_REVIEW'});assert.deepEqual(parse({status:'PAYMENT_EXCEEDS_DOWN_PAYMENT'}),{status:'PAYMENT_EXCEEDS_DOWN_PAYMENT'});assert.throws(()=>parse({status:'POSTED'}));assert.throws(()=>parse({status:'CONFIG_REQUIRED',source:'secret'}));});
