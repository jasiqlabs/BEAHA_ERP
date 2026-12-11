import type {EmployeeSummary,EmployeeDetail,EmployeePage,EmployeeCreate,EmployeePatch,EmployeeStatus,EmployeeSalarySettings,AuditPage,EmployeeBranchOption,EmployeeBranchPage,EmployeeAccountOption,EmployeeAccountPage,OperationResult} from '@beaha/contracts';
import {record,string,boolean,number,array,page,params,segment,read,write,bad,auditSummary} from '../identity/admin-api.ts';
export const E={view:'employees.view',create:'employees.create',edit:'employees.edit',status:'employees.change_status',history:'employees.history',salaryView:'employees.payroll_settings.view',salaryManage:'employees.payroll_settings.manage'} as const;
type Query=Record<string,string|number|boolean|undefined|null>;
function ref(v:unknown){const s=string(v);if(!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(s))return bad();return s;}
function revision(v:unknown){const s=string(v);if(!/^[1-9][0-9]{0,18}$/.test(s)||BigInt(s)>9223372036854775807n)return bad();return s;}
function summary(v:unknown):EmployeeSummary{const x=record(v);return {id:ref(x.id),userId:ref(x.userId),name:string(x.name),mobileDisplay:string(x.mobileDisplay),roleName:string(x.roleName),branchName:string(x.branchName),active:boolean(x.active),portalEligible:boolean(x.portalEligible),version:revision(x.version),allowedActions:array(x.allowedActions,string)};}
function detail(v:unknown,showSalary:boolean):EmployeeDetail{const x=record(v);return {...summary(x),branchId:ref(x.branchId),accountActive:boolean(x.accountActive),roleActive:boolean(x.roleActive),...(showSalary&&Object.hasOwn(x,'salarySettings')?{salarySettings:x.salarySettings===null?null:salary(x.salarySettings)}:{})};}
function salary(v:unknown):EmployeeSalarySettings{const x=record(v),baseMonthlyMinor=string(x.baseMonthlyMinor),workingStart=string(x.workingStart),rate=x.deductionBasisPoints,days=x.allowedAbsenceDays;if(!/^(0|[1-9][0-9]{0,18})$/.test(baseMonthlyMinor)||BigInt(baseMonthlyMinor)>9223372036854775807n||!/^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(workingStart)||typeof rate!=='number'||!Number.isInteger(rate)||rate<0||rate>10000||typeof days!=='number'||!Number.isInteger(days)||days<0||days>31)return bad();return {baseMonthlyMinor,workingStart,deductionBasisPoints:rate,allowedAbsenceDays:days};}
function branch(v:unknown):EmployeeBranchOption{const x=record(v);return {id:ref(x.id),name:string(x.name),active:boolean(x.active)};}
function account(v:unknown):EmployeeAccountOption{const x=record(v);return {id:ref(x.id),name:string(x.name),mobileDisplay:string(x.mobileDisplay),roleName:string(x.roleName)};}
function bounded<T extends {id:string}>(v:unknown,parse:(x:unknown)=>T){const p=page(v,parse);if(p.items.length>50||new Set(p.items.map(x=>x.id)).size!==p.items.length)return bad();return p;}
function receipt(v:unknown):OperationResult{const x=record(v);if(x.state!=='CONFIRMED')return bad();return {state:'CONFIRMED',resultRef:ref(x.resultRef),resultVersion:revision(x.resultVersion)};}
export const employeeApi={
 async list(q:Query):Promise<EmployeePage>{const v=await read('/employees'+params(q)),x=record(v),p=bounded(v,summary);if(!Object.hasOwn(x,'summary'))return p;const s=record(x.summary),total=number(s.total),active=number(s.active),inactive=number(s.inactive),portalEligible=number(s.portalEligible);if(active+inactive!==total||portalEligible>active)return bad();return {...p,summary:{total,active,inactive,portalEligible}};},
 async detail(id:string,showSalary=false):Promise<EmployeeDetail>{const row=detail(await read('/employees/'+segment(id)),showSalary);if(row.id!==id)return bad();return row;},
 async branches(q:Query):Promise<EmployeeBranchPage>{return bounded(await read('/employees/branches'+params(q)),branch);},
 async accounts(q:Query):Promise<EmployeeAccountPage>{return bounded(await read('/employees/accounts'+params(q)),account);},
 async create(body:EmployeeCreate,csrf:string){return receipt(await write('/employees','POST',body,csrf));},
 async edit(id:string,body:EmployeePatch,csrf:string){const r=receipt(await write('/employees/'+segment(id),'PATCH',body,csrf));if(r.resultRef!==id)return bad();return r;},
 async status(id:string,body:EmployeeStatus,csrf:string){const r=receipt(await write('/employees/'+segment(id)+'/status','POST',body,csrf));if(r.resultRef!==id)return bad();return r;},
 async history(id:string,cursor:string|null):Promise<AuditPage>{const p=page(await read('/employees/'+segment(id)+'/history'+params({cursor,limit:25})),auditSummary);if(p.items.length>50)return bad();return p;},
 async operation(key:string,action:string){return receipt(await read('/employees/operations/'+segment(key)+params({action})));}
};
