import type {PayslipIssueInput,PayslipIssueReceipt,PayslipPage,PayslipView,PayrollReviewInput} from '@beaha/contracts';
import {record,string,number,page,bad,read,write,params,segment} from '../identity/admin-api.ts';
import {businessDate,selfieRef,serverInstant} from './attendance-mark-api.ts';
import {parseCalculation,parseIssuedPayrollSummary} from './payroll-api.ts';
import type {Period} from './payroll-api.ts';
const root='/attendance/payroll',ownRoot='/attendance/me/payslips';
const prefix=(p:Period)=>String(p.year)+'-'+String(p.month).padStart(2,'0');
function name(v:unknown){const s=string(v);if(!s.trim())return bad();return s;}
export function parsePayslip(v:unknown):PayslipView{
 const x=record(v),year=number(x.year),month=number(x.month);if(year<1900||year>9998||month<1||month>12)return bad();
 const p={year,month},eligibleFrom=businessDate(x.eligibleFrom),eligibleTo=businessDate(x.eligibleTo),generatedAt=serverInstant(x.generatedAt),calculation=parseCalculation(x.calculation);
 if(!eligibleFrom.startsWith(prefix(p)+'-')||!eligibleTo.startsWith(prefix(p)+'-')||eligibleFrom>eligibleTo||calculation.state!=='READY'||Date.parse(generatedAt)<Date.UTC(year,month,1)-19800000)return bad();
 return {id:selfieRef(x.id),companyName:name(x.companyName),employeeName:name(x.employeeName),branchName:name(x.branchName),...p,eligibleFrom,eligibleTo,calculation,generatedAt};
}
function receipt(v:unknown,p:PayrollReviewInput):PayslipIssueReceipt{const x=record(v);if(x.state!=='CONFIRMED'||selfieRef(x.branchId)!==p.branchId||selfieRef(x.employeeId)!==p.employeeId||businessDate(x.resultDate)!==prefix(p)+'-01')return bad();return {state:'CONFIRMED',resultRef:selfieRef(x.resultRef),branchId:p.branchId,employeeId:p.employeeId,resultDate:prefix(p)+'-01'};}
function list(v:unknown,p?:Period):PayslipPage{const data=page(v,parsePayslip);if(data.items.length>50||new Set(data.items.map(x=>x.id)).size!==data.items.length||data.items.some(x=>p&&(x.year!==p.year||x.month!==p.month)))return bad();const x=record(v);return {...data,...(p&&Object.hasOwn(x,'issuedSummary')?{issuedSummary:parseIssuedPayrollSummary(x.issuedSummary)}:{})};}
export const payslipApi={
 async issue(x:PayslipIssueInput,csrf:string){return receipt(await write(root+'/issue','POST',x,csrf),x);},
 async operation(key:string,p:PayrollReviewInput){return receipt(await read(root+'/issue/operations/'+segment(key)),p);},
 async list(branchId:string,p:Period,q:{search:string;cursor:string|null;limit:number;employeeId?:string;includeSummary?:boolean}){return list(await read(root+'/payslips'+params({branchId,...p,...q})),p);},
 async own(q:{cursor:string|null;limit:number}){return list(await read(ownRoot+params(q)));},
 async detail(id:string,own:boolean){const v=parsePayslip(await read((own?ownRoot:root+'/payslips')+'/'+segment(id)));if(v.id!==id)return bad();return v;}
};
