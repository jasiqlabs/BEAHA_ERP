import type {PayrollPolicy,PayrollPolicyView,PayrollPolicyInput,PayrollCalculation,PayrollReviewPage,PayrollReviewView,PayrollReviewInput,AttendanceReportBranch} from '@beaha/contracts';
import {record,string,boolean,number,array,page,bad,read,write,params,segment} from '../identity/admin-api.ts';
import {businessDate,selfieRef} from './attendance-mark-api.ts';
export const PAY={view:'attendance.payroll.view',review:'attendance.payroll.review',issue:'attendance.payroll.issue',own:'attendance.own.payslips',policyView:'attendance.payroll_policy.view',policyManage:'attendance.payroll_policy.manage'} as const;
export type Period={year:number;month:number};
const max=9223372036854775807n;
function integer(v:unknown,lo:number,hi:number){const n=number(v);if(n<lo||n>hi)return bad();return n;}
function decimal(v:unknown){const s=string(v);if(!/^(0|[1-9][0-9]{0,18})$/.test(s)||BigInt(s)>max)return bad();return s;}
function choice<T extends string>(v:unknown,options:readonly T[]):T{if(typeof v!=='string'||!(options as readonly string[]).includes(v))return bad();return v as T;}
function period(v:Record<string,unknown>,expected:Period){if(integer(v.year,1900,9998)!==expected.year||integer(v.month,1,12)!==expected.month)return bad();}
const prefix=(p:Period)=>String(p.year)+'-'+String(p.month).padStart(2,'0');
export function parsePolicy(v:unknown,p:Period):PayrollPolicy{
 const x=record(v),weeklyOffDays=array(x.weeklyOffDays,d=>integer(d,0,6)),holidays=array(x.holidays,businessDate),lateDeduction=boolean(x.lateDeduction),graceMinutes=integer(x.graceMinutes,0,1439);
 if(weeklyOffDays.length>7||new Set(weeklyOffDays).size!==weeklyOffDays.length||holidays.length>31||new Set(holidays).size!==holidays.length||holidays.some(d=>!d.startsWith(prefix(p)+'-'))||(!lateDeduction&&graceMinutes!==0))return bad();
 return {deductionBase:choice(x.deductionBase,['MONTHLY','DAILY']),weeklyOffDays,holidays,lateDeduction,graceMinutes,missingClockOut:choice(x.missingClockOut,['IGNORE','BLOCK']),partialMonth:choice(x.partialMonth,['CALENDAR_DAYS','WORKING_DAYS']),salaryRevision:choice(x.salaryRevision,['START','END'])};
}
export function parseCalculation(v:unknown):PayrollCalculation{
 const x=record(v);
 if(x.state==='BLOCKED')return {state:'BLOCKED',reason:choice(x.reason,['CONFIG_REQUIRED','PERIOD_NOT_CLOSED','EMPLOYMENT_UNVERIFIED','SALARY_UNCONFIGURED','ATTENDANCE_INCOMPLETE','INVALID_FACTS','NO_WORKING_DAYS'])};
 if(x.state!=='READY')return bad();
 const baseMonthlyMinor=decimal(x.baseMonthlyMinor),grossMinor=decimal(x.grossMinor),deductionMinor=decimal(x.deductionMinor),netMinor=decimal(x.netMinor),workingDays=integer(x.workingDays,1,31),presentDays=integer(x.presentDays,0,31),absentDays=integer(x.absentDays,0,31),allowedAbsences=integer(x.allowedAbsences,0,31),excessAbsences=integer(x.excessAbsences,0,31),lateDays=integer(x.lateDays,0,31),deductionBasisPoints=integer(x.deductionBasisPoints,0,10000);
 if(presentDays+absentDays!==workingDays||excessAbsences!==Math.max(0,absentDays-allowedAbsences)||lateDays>presentDays||BigInt(grossMinor)>BigInt(baseMonthlyMinor)||BigInt(deductionMinor)+BigInt(netMinor)!==BigInt(grossMinor))return bad();
 return {state:'READY',baseMonthlyMinor,grossMinor,workingDays,presentDays,absentDays,allowedAbsences,excessAbsences,lateDays,deductionBasisPoints,deductionMinor,netMinor};
}
export function money(minor:string){const n=BigInt(decimal(minor));return '₹'+(n/100n).toLocaleString('en-IN')+'.'+String(n%100n).padStart(2,'0');}
export function percent(bps:number){return (bps/100).toFixed(2)+'%';}
export function periodLabel(p:Period){return new Intl.DateTimeFormat('en-IN',{month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(Date.UTC(p.year,p.month-1,1)));}
function row(v:unknown,p:Period){const x=record(v),calculation=parseCalculation(x.calculation),eligibleFrom=x.eligibleFrom===null?null:businessDate(x.eligibleFrom),eligibleTo=x.eligibleTo===null?null:businessDate(x.eligibleTo);if((eligibleFrom===null)!==(eligibleTo===null)||eligibleFrom&&eligibleTo&&(eligibleFrom>eligibleTo||!eligibleFrom.startsWith(prefix(p)+'-')||!eligibleTo.startsWith(prefix(p)+'-'))||calculation.state==='READY'&&!eligibleFrom)return bad();const issuedPayslipId=x.issuedPayslipId===undefined?undefined:selfieRef(x.issuedPayslipId);if(issuedPayslipId&&calculation.state!=='READY')return bad();return {employeeId:selfieRef(x.employeeId),employeeName:string(x.employeeName),eligibleFrom,eligibleTo,calculation,...(issuedPayslipId?{issuedPayslipId}:{})};}
function branch(v:unknown):AttendanceReportBranch{const x=record(v);return {id:selfieRef(x.id),name:string(x.name),active:boolean(x.active)};}
function policyView(v:unknown,branchId:string,p:Period):PayrollPolicyView{const x=record(v);period(x,p);if(selfieRef(x.branchId)!==branchId)return bad();const version=decimal(x.version),policy=x.policy===null?null:parsePolicy(x.policy,p);if((version==='0')!==(policy===null))return bad();return {branchId,branchName:string(x.branchName),...p,version,policy,allowedActions:array(x.allowedActions,string)};}
function receipt(v:unknown,branchId:string,p:Period){const x=record(v);if(x.state!=='CONFIRMED'||selfieRef(x.resultRef)!==branchId||selfieRef(x.branchId)!==branchId||businessDate(x.resultDate)!==prefix(p)+'-01')return bad();const resultVersion=decimal(x.resultVersion);if(resultVersion==='0')return bad();return {state:'CONFIRMED' as const,resultRef:branchId,resultVersion};}
const root='/attendance/payroll';
export const payrollApi={
 async branches(policy:boolean,q:{search:string;cursor:string|null;limit:number}){const p=page(await read(root+(policy?'/policy':'')+'/branches'+params(q)),branch);if(p.items.length>50||new Set(p.items.map(x=>x.id)).size!==p.items.length||policy&&p.items.some(x=>!x.active))return bad();return p;},
 async policy(branchId:string,p:Period){return policyView(await read(root+'/policy/'+segment(branchId)+params(p)),branchId,p);},
 async savePolicy(branchId:string,p:Period,x:PayrollPolicyInput,csrf:string){return receipt(await write(root+'/policy/'+segment(branchId)+params(p),'PUT',x,csrf),branchId,p);},
 async policyOperation(key:string,branchId:string,p:Period){return receipt(await read(root+'/policy/operations/'+segment(key)),branchId,p);},
 async list(branchId:string,p:Period,q:{search:string;cursor:string|null;limit:number}):Promise<PayrollReviewPage>{const v=await read(root+params({branchId,...p,...q})),x=record(v);period(x,p);if(selfieRef(x.branchId)!==branchId)return bad();const rows=page(v,z=>row(z,p));if(rows.items.length>50||new Set(rows.items.map(z=>z.employeeId)).size!==rows.items.length)return bad();return {...rows,branchId,branchName:string(x.branchName),...p,allowedActions:array(x.allowedActions,string)};},
 async review(x:PayrollReviewInput,csrf:string):Promise<PayrollReviewView>{const v=record(await write(root+'/review','POST',x,csrf));period(v,x);const employee=row(v,x),branchId=selfieRef(v.branchId),policy=v.policy===null?null:parsePolicy(v.policy,x),policyVersion=decimal(v.policyVersion),reviewFingerprint=v.reviewFingerprint===null?null:string(v.reviewFingerprint);if(branchId!==x.branchId||employee.employeeId!==x.employeeId||(policy===null)!==(policyVersion==='0')||reviewFingerprint!==null&&!/^[0-9a-f]{64}$/.test(reviewFingerprint)||(employee.calculation.state==='READY'&&!employee.issuedPayslipId)!==(reviewFingerprint!==null)||employee.calculation.state==='READY'&&!policy)return bad();return {branchId,branchName:string(v.branchName),year:x.year,month:x.month,...employee,policy,policyVersion,companyName:v.companyName===null?null:string(v.companyName),reviewFingerprint};}
};
