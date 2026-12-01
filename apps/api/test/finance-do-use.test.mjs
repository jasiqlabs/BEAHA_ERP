import test from 'node:test';import assert from 'node:assert/strict';
import {validDoUseContext,doUseLockKey,lockFinanceDoUse,insertFinanceDoUse} from '../src/modules/finance-do/finance-do-use.ts';
const id=n=>'10000000-0000-4000-8000-'+String(n).padStart(12,'0');
const c={providerId:id(1),doNumber:'000-A',evidenceId:id(2),actorId:id(3),branchId:id(4),customerId:id(5),providerRevision:'1',policyRevision:'a'.repeat(64),expectedFinanceMinor:'1518408',payableMinor:'1884800',actualCustomerMinor:'316200'};
test('identity uses immutable provider and exact DO, not mutable name or revision',()=>{assert.equal(doUseLockKey(c.providerId,c.doNumber),doUseLockKey(c.providerId,c.doNumber));assert.notEqual(doUseLockKey(c.providerId,c.doNumber),doUseLockKey(id(8),c.doNumber));assert.notEqual(doUseLockKey(c.providerId,c.doNumber),doUseLockKey(c.providerId,'000-a'));assert.throws(()=>doUseLockKey(c.providerId,' A '));});
test('amount conservation and immutable scope are validated before insertion',()=>{assert.equal(validDoUseContext(c),true);for(const patch of [{expectedFinanceMinor:'0'},{actualCustomerMinor:'366393'},{expectedFinanceMinor:'1.5'},{policyRevision:'fake'},{providerRevision:'0'},{branchId:'not-id'},{doNumber:'A\nB'}])assert.equal(validDoUseContext({...c,...patch}),false);});
test('duplicate check locks before scoped existence read and leaks no previous sale',async()=>{const calls=[];const tx=table=>{assert.equal(table,'finance_do_use');return {where(q){calls.push(q);return {async first(field){assert.equal(field,'provider_id');return {provider_id:c.providerId,sale_id:id(9)};}};}};};tx.raw=async(sql,args)=>{assert.match(sql,/pg_advisory_xact_lock/);calls.push(args[0]);};assert.deepEqual(await lockFinanceDoUse(tx,c),{status:'DO_ALREADY_USED'});assert.deepEqual(calls,[doUseLockKey(c.providerId,c.doNumber),{provider_id:c.providerId,do_number:c.doNumber}]);});
test('unconsumed DO is available and write is limited to durable link',async()=>{let row;const tx=table=>{assert.equal(table,'finance_do_use');return {where:()=>({first:async()=>undefined}),insert:async v=>{row=v;}};};tx.raw=async()=>{};assert.deepEqual(await lockFinanceDoUse(tx,c),{status:'DO_AVAILABLE'});assert.deepEqual(await insertFinanceDoUse(tx,c,id(9)),{status:'DO_USE_ASSEMBLED'});assert.deepEqual(row,{sale_id:id(9),evidence_id:c.evidenceId,provider_id:c.providerId,do_number:c.doNumber,expected_finance_minor:c.expectedFinanceMinor});});
test('invalid and failed insertion propagate rather than returning false success',async()=>{let writes=0;const tx=()=>({insert:async()=>{writes++;throw Error('unique violation');}});await assert.rejects(insertFinanceDoUse(tx,{...c,expectedFinanceMinor:'0'},id(9)));assert.equal(writes,0);await assert.rejects(insertFinanceDoUse(tx,c,id(9)),/unique violation/);assert.equal(writes,1);});

test('BE21 receiving candidate separates expected finance, actual collections and balance, not lender settlement',async()=>{
 const {financeReportAmounts}=await import('../src/modules/finance-do/finance-review-amounts.ts');
 assert.deepEqual(financeReportAmounts('1884800','1518408','316200'),{invoicePayable:'1884800',expectedNet:'1518408',customerDue:'366392',actualCustomer:'316200',remainingCustomer:'50192'});
 assert.equal(financeReportAmounts('10000','10000','0').remainingCustomer,'0');
 for(const values of [['10000','10001','0'],['10000','9000','1001'],['10000','0','0'],['10000','5000.5','0'],['10000','5000','-1'],['9223372036854775808','5000','0']])assert.throws(()=>financeReportAmounts(...values));
});

test('Finance DO report requires exact deployment attestation, explicit grant and verified historical provider proof',async()=>{
 const {financeReportReceivingApproved,financeReportAvailable,FINANCE_REPORT_RECEIVING_REVISION}=await import('../src/modules/finance-do/finance-report.ts');
 assert.equal(financeReportReceivingApproved({}),false);assert.equal(financeReportReceivingApproved({BEAHA_FINANCE_REPORT_RECEIVING_REVISION:'true'}),false);assert.equal(financeReportReceivingApproved({BEAHA_FINANCE_REPORT_RECEIVING_REVISION:FINANCE_REPORT_RECEIVING_REVISION}),true);
 const a={actions:['reports.finance_do.view']};let calls=0;
 const tx=proof=>table=>{assert.equal(table,'finance_provider_revision as r');calls++;return {join(){return this;},where(){return this;},first:async()=>proof};};
 assert.equal(await financeReportAvailable(tx(undefined),a,false),false);assert.equal(calls,0);
 await assert.rejects(financeReportAvailable(tx(undefined),{actions:[]},true));assert.equal(calls,0);
 assert.equal(await financeReportAvailable(tx(undefined),a,true),false);assert.equal(await financeReportAvailable(tx({provider_id:id(1)}),a,true),true);
});
