import {id,invalid} from '../identity/public.ts';
import {parsePayrollPolicy,payrollMonth} from './payroll-policy.ts';
function exact(v:unknown,keys:string[]):Record<string,unknown>{
 if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).length!==keys.length||keys.some(k=>!Object.hasOwn(v,k)))throw invalid('request','Review the payroll details.');
 return v as Record<string,unknown>;
}
export function payrollPeriodQuery(v:unknown){
 const x=exact(v,['year','month']);
 if(typeof x.year!=='string'||!/^\d{4}$/.test(x.year)||typeof x.month!=='string'||!/^(?:[1-9]|1[0-2])$/.test(x.month))throw invalid('period','Select a valid payroll month and year.');
 const year=Number(x.year),month=Number(x.month),period=payrollMonth(year,month);
 if(!period)throw invalid('period','Select a valid payroll month and year.');
 return {year,month,period};
}
export function payrollPolicyInput(v:unknown,year:number,month:number){
 const x=exact(v,['policy','expectedVersion','requestKey']),policy=parsePayrollPolicy(x.policy,year,month);
 if(!policy)throw invalid('policy','Select all payroll rules and valid holiday dates before saving.');
 const version=x.expectedVersion;
 if(typeof version!=='string'||!/^(0|[1-9][0-9]{0,18})$/.test(version)||BigInt(version)>9223372036854775807n)throw invalid('expectedVersion','Refresh payroll policy before saving.');
 return {policy,expectedVersion:version,requestKey:id(x.requestKey,'requestKey')};
}

export function payrollReviewInput(v:unknown){
 const x=exact(v,['branchId','employeeId','year','month']);
 if(typeof x.year!=='number'||typeof x.month!=='number'||!payrollMonth(x.year,x.month))throw invalid('period','Select a valid payroll month and year.');
 return {branchId:id(x.branchId,'branchId'),employeeId:id(x.employeeId,'employeeId'),year:x.year,month:x.month};
}

export function payslipIssueInput(v:unknown){
 const x=exact(v,['branchId','employeeId','year','month','reviewFingerprint','confirmedEligibility','requestKey']);
 const p=payrollReviewInput({branchId:x.branchId,employeeId:x.employeeId,year:x.year,month:x.month});
 if(x.confirmedEligibility!==true)throw invalid('confirmedEligibility','Confirm the employee’s eligible payroll period.');
 if(typeof x.reviewFingerprint!=='string'||!/^[0-9a-f]{64}$/.test(x.reviewFingerprint))throw invalid('reviewFingerprint','Refresh the payroll review before generating a payslip.');
 return {...p,reviewFingerprint:x.reviewFingerprint,confirmedEligibility:true as const,requestKey:id(x.requestKey,'requestKey')};
}
