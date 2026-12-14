import test from 'node:test';
import assert from 'node:assert/strict';
import {parsePolicy,parseCalculation,money,payrollApi,parseIssuedPayrollSummary,aggregateMoney} from '../src/modules/attendance/payroll-api.ts';
const branch='a0000000-0000-4000-8000-000000000001',employee='a0000000-0000-4000-8000-000000000002',key='a0000000-0000-4000-8000-000000000003',period={year:2026,month:10};
const policy={deductionBase:'DAILY',weeklyOffDays:[0],holidays:['2026-10-02'],lateDeduction:false,graceMinutes:0,missingClockOut:'IGNORE',partialMonth:'CALENDAR_DAYS',salaryRevision:'START'};
const calculation={state:'READY',baseMonthlyMinor:'3000000',grossMinor:'3000000',workingDays:30,presentDays:25,absentDays:5,allowedAbsences:2,excessAbsences:3,lateDays:0,deductionBasisPoints:1000,deductionMinor:'30000',netMinor:'2970000'};
test('policy options and explicit calendar must be valid',()=>{assert.deepEqual(parsePolicy(policy,period),policy);for(const change of [{deductionBase:''},{weeklyOffDays:[0,0]},{holidays:['2026-11-01']},{graceMinutes:1},{salaryRevision:undefined},{lateDeduction:'false'}])assert.throws(()=>parsePolicy({...policy,...change},period));});
test('exact display and reconciliation, no invalid net or unsupported arithmetic values',()=>{assert.deepEqual(parseCalculation(calculation),calculation);assert.equal(money('2970000'),'₹29,700.00');assert.equal(money('9223372036854775807'),'₹92,23,37,20,36,85,47,758.07');for(const change of [{netMinor:'2970001'},{excessAbsences:2},{workingDays:29},{lateDays:26},{baseMonthlyMinor:'9223372036854775808'},{grossMinor:'03000000'}])assert.throws(()=>parseCalculation({...calculation,...change}));assert.deepEqual(parseCalculation({state:'BLOCKED',reason:'ATTENDANCE_INCOMPLETE',netMinor:'0'}),{state:'BLOCKED',reason:'ATTENDANCE_INCOMPLETE'});});
test('review request uses exact period and IDs and validates scope and fingerprint',async()=>{const prior=globalThis.fetch;let body={branchId:branch,branchName:'North',employeeId:employee,employeeName:'Synthetic',...period,eligibleFrom:'2026-10-01',eligibleTo:'2026-10-31',calculation,policy,policyVersion:'1',companyName:'Synthetic company',reviewFingerprint:'a'.repeat(64)};const requests=[];globalThis.fetch=async(path,init)=>{requests.push({path,init});return new Response(JSON.stringify(body));};try{const req={branchId:branch,employeeId:employee,...period};assert.equal((await payrollApi.review(req,'csrf')).calculation.netMinor,'2970000');assert.deepEqual(JSON.parse(requests[0].init.body),req);assert.equal(requests[0].path,'/api/v1/attendance/payroll/review');body={...body,employeeId:branch};await assert.rejects(payrollApi.review(req,'csrf'));body={...body,employeeId:employee,reviewFingerprint:null};await assert.rejects(payrollApi.review(req,'csrf'));}finally{globalThis.fetch=prior;}});
test('policy save and recovery accept only confirmed matching branch and month',async()=>{const prior=globalThis.fetch;let date='2026-10-01';const calls=[];globalThis.fetch=async(path,init)=>{calls.push({path,init});return new Response(JSON.stringify({state:'CONFIRMED',resultRef:branch,branchId:branch,resultDate:date,resultVersion:'1'}));};try{const payload={policy,expectedVersion:'0',requestKey:key};assert.equal((await payrollApi.savePolicy(branch,period,payload,'csrf')).resultVersion,'1');assert.equal(calls[0].init.method,'PUT');assert.deepEqual(JSON.parse(calls[0].init.body),payload);assert.equal((await payrollApi.policyOperation(key,branch,period)).resultRef,branch);date='2026-11-01';await assert.rejects(payrollApi.policyOperation(key,branch,period));}finally{globalThis.fetch=prior;}});

test('issued payroll summary supports exact totals across multiple employees and rejects inconsistent values',()=>{
 const v={count:3,grossMinor:'18446744073709551614',deductionMinor:'300',netMinor:'18446744073709551314'};
 assert.deepEqual(parseIssuedPayrollSummary(v),v);
 assert.equal(aggregateMoney('2970000'),'₹29,700.00');
 assert.equal(aggregateMoney('18446744073709551614'),'₹1,84,46,74,40,73,70,95,516.14');
 assert.deepEqual(parseIssuedPayrollSummary({count:0,grossMinor:'0',deductionMinor:'0',netMinor:'0'}),{count:0,grossMinor:'0',deductionMinor:'0',netMinor:'0'});
 for(const patch of [{count:-1},{count:0},{grossMinor:'01'},{deductionMinor:'-1'},{netMinor:'1'},{grossMinor:'1'.repeat(41)}])assert.throws(()=>parseIssuedPayrollSummary({...v,...patch}));
});
test('monthly payroll includes opt-in summary while old response remains valid',async()=>{
 const previous=globalThis.fetch;let response={branchId:branch,branchName:'North',...period,items:[],nextCursor:null,allowedActions:['attendance.payroll.view']};
 const calls=[];globalThis.fetch=async(path)=>{calls.push(path);return new Response(JSON.stringify(response));};
 try{
  const old=await payrollApi.list(branch,period,{search:'',cursor:null,limit:25});assert.equal(old.issuedSummary,undefined);assert.ok(!calls[0].includes('includeSummary'));
  response={...response,issuedSummary:{count:1,grossMinor:'5000',deductionMinor:'1000',netMinor:'4000'}};
  const next=await payrollApi.list(branch,period,{search:'',cursor:null,limit:25,includeSummary:true});
  assert.ok(calls[1].includes('includeSummary=true'));assert.equal(next.issuedSummary.netMinor,'4000');
 }finally{globalThis.fetch=previous;}
});

test('automatic roster mode is optional, strictly boolean and retains legacy policy shape',()=>{assert.deepEqual(parsePolicy({...policy,automaticRoster:false},period),policy);assert.deepEqual(parsePolicy({...policy,automaticRoster:true},period),{...policy,automaticRoster:true});assert.throws(()=>parsePolicy({...policy,automaticRoster:'true'},period));});
