import {noteWorkspaceChange,noteWorkspaceEmployeeChange} from '../../platform/workspace-changes.ts';
import {randomUUID} from 'node:crypto';
import {ApiFault} from '../../platform/http-fault.ts';
import {IdentityAuthService,requireAdminKeys,changeDigest,assertSamePayload,id,absent,stale,pageInput,cursorBinding,decodeCursor,encodeCursor,searchText,prefixPattern,invalid} from '../identity/public.ts';
import type {Tx,AuthorizedIdentity} from '../identity/public.ts';
import {payrollReviewBranch,payrollReviewBranches,payrollIssueBranch} from '../locations/public.ts';
import {employeePayrollSelf} from '../employees/public.ts';
import {payrollMonth} from './payroll-policy.ts';
import {payslipIssueInput,payrollPeriodQuery} from './payroll-input.ts';
import {PAY_VIEW,PAY_REVIEW,payrollReviewFacts} from './payroll-review-service.ts';
import {issuedForEmployee,payslipRows,payslipView,issuedPayrollSummary} from './payroll-issued-read.ts';
import {issueDecision} from './payslip-issue-policy.ts';
export const PAY_ISSUE='attendance.payroll.issue',OWN_PAYSLIPS='attendance.own.payslips';
const issueActions=[PAY_VIEW,PAY_REVIEW,PAY_ISSUE],ownActions=['employees.portal.access',OWN_PAYSLIPS];
type Request={token:unknown;csrf?:unknown};
type Receipt={branch_id:string;result_ref:string;result_date:string;digest:Buffer};
function code(e:unknown){return e&&typeof e==='object'&&'code'in e?String(e.code):'';}
function constraint(e:unknown){return e&&typeof e==='object'&&'constraint'in e?String(e.constraint):'';}
function issueUnavailable(){return new ApiFault(409,{code:'PAYROLL_UNAVAILABLE',message:'Payroll could not be issued. Refresh authorized records or contact your administrator.'});}
async function receipt(tx:Tx,a:AuthorizedIdentity,key:string,digest?:Buffer){
 const op=await tx('attendance_operation').where({actor_id:a.user.id,action_key:PAY_ISSUE,request_key:key,result_kind:'PAYSLIP'}).select('branch_id','result_ref','digest',tx.raw("to_char(result_date,'YYYY-MM-DD') AS result_date")).first() as Receipt|undefined;
 if(!op)return null;
 await payrollIssueBranch(tx,a,op.branch_id);
 if(digest)assertSamePayload(op.digest,digest);
 const slip=await payslipRows(tx).where({id:op.result_ref,branch_id:op.branch_id,period_start:op.result_date}).first();if(!slip)throw absent();
 return {state:'CONFIRMED' as const,resultRef:slip.id,branchId:slip.branch_id,employeeId:slip.employee_id,resultDate:op.result_date};
}
export class PayslipService{
 constructor(private readonly auth:IdentityAuthService,private readonly env:Readonly<Record<string,string|undefined>>){}
 async issue(req:Request,body:unknown){
  const x=payslipIssueInput(body),keys=requireAdminKeys(this.env),period=payrollMonth(x.year,x.month)!,hash=changeDigest(keys.operation,PAY_ISSUE,x.employeeId,x);
  try{return await this.auth.authorize(req.token,{actions:issueActions,mutation:true,exclusive:true,csrf:req.csrf},async(tx,a)=>{
   await payrollIssueBranch(tx,a,x.branchId,true);
   const previous=await receipt(tx,a,x.requestKey,hash);if(previous)return previous;
   if(await issuedForEmployee(tx,x.branchId,x.employeeId,period.first))throw new ApiFault(409,{code:'ALREADY_ISSUED',message:'A payslip has already been issued. Refresh payroll to view it.'});
   const fresh=await payrollReviewFacts(tx,a,x.branchId,x.employeeId,x.year,x.month,keys.operation),v=fresh.view,c=v.calculation;
   const decision=issueDecision(v,fresh.salaryProfileVersion,x.reviewFingerprint);
   if(decision==='STALE_REVIEW')throw stale();
   if(decision==='COMPANY_REQUIRED')throw new ApiFault(409,{code:'CONFIG_REQUIRED',message:'Configure the company name before generating a payslip.'});
   if(decision!=='READY'||c.state!=='READY'||!v.companyName||!v.eligibleFrom||!v.eligibleTo||!v.reviewFingerprint||!fresh.salaryProfileVersion)throw new ApiFault(409,{code:'PAYROLL_NOT_READY',message:'Refresh payroll and resolve the missing information before generating a payslip.'});
   const ref=randomUUID();
   await tx('attendance_payslip').insert({id:ref,employee_id:x.employeeId,branch_id:x.branchId,period_start:period.first,policy_version:v.policyVersion,salary_profile_version:fresh.salaryProfileVersion,eligible_from:v.eligibleFrom,eligible_to:v.eligibleTo,company_name:v.companyName,employee_name:v.employeeName,branch_name:v.branchName,base_monthly_minor:c.baseMonthlyMinor,gross_minor:c.grossMinor,working_days:c.workingDays,present_days:c.presentDays,absent_days:c.absentDays,allowed_absences:c.allowedAbsences,excess_absences:c.excessAbsences,late_days:c.lateDays,deduction_basis_points:c.deductionBasisPoints,deduction_minor:c.deductionMinor,net_minor:c.netMinor,review_fingerprint:Buffer.from(v.reviewFingerprint,'hex'),issued_by:a.user.id});
   await tx('attendance_audit').insert({id:randomUUID(),actor_id:a.user.id,branch_id:x.branchId,event_key:PAY_ISSUE,target_ref:ref,request_key:x.requestKey,safe_changes:JSON.stringify({period:period.first,issued:true})});
   await tx('attendance_operation').insert({actor_id:a.user.id,action_key:PAY_ISSUE,request_key:x.requestKey,branch_id:x.branchId,digest:hash,result_kind:'PAYSLIP',result_ref:ref,result_date:period.first,result_version:null});
 noteWorkspaceChange(tx,x.branchId,'payroll');noteWorkspaceEmployeeChange(tx,x.employeeId,'ownPayslip');
   return {state:'CONFIRMED' as const,resultRef:ref,branchId:x.branchId,employeeId:x.employeeId,resultDate:period.first};
  });}catch(e){
   if(code(e)==='23505'&&constraint(e)==='attendance_operation_pkey')return this.auth.authorize(req.token,{actions:issueActions,interactive:true},async(tx,a)=>{const previous=await receipt(tx,a,x.requestKey,hash);if(!previous)throw issueUnavailable();return previous;});
   if(code(e)==='23505'&&constraint(e)==='attendance_payslip_employee_period_key')throw issueUnavailable();
   throw e;
  }
 }
 async operation(req:Request,value:unknown){const key=id(value,'requestKey');return this.auth.authorize(req.token,{actions:issueActions,interactive:true},async(tx,a)=>{const op=await receipt(tx,a,key);if(!op)throw absent();return op;});}
 async list(req:Request,input:unknown){
  const {q,limit,cursor}=pageInput(input,['branchId','year','month','search','employeeId','includeSummary']),branchId=id(q.branchId,'branchId'),{year,month,period}=payrollPeriodQuery({year:q.year,month:q.month}),search=searchText(q.search),keys=requireAdminKeys(this.env);
  const employeeId=q.employeeId===undefined?undefined:id(q.employeeId,'employeeId');
  if(q.includeSummary!==undefined&&q.includeSummary!=='true'&&q.includeSummary!=='false')throw invalid('includeSummary','Choose whether to include totals.');
  return this.auth.authorize(req.token,{actions:[PAY_VIEW],interactive:true},async(tx,a)=>{
   await payrollReviewBranch(tx,a,PAY_VIEW,branchId);
   const binding=cursorBinding(keys.cursor,a,'payroll-issued',{branchId,year,month,search,limit,...(employeeId?{employeeId}:{})}),anchor=decodeCursor(keys.cursor,binding,cursor);
   const query=payslipRows(tx).where({branch_id:branchId,period_start:period.first});
   if(employeeId)query.where('employee_id',employeeId);
   if(search)query.whereRaw("lower(employee_name) LIKE lower(?) ESCAPE '!'",[prefixPattern(search)]);
   if(anchor)query.whereRaw('(lower(employee_name),id) > (?,?::uuid)',anchor);
   const rows=await query.orderByRaw('lower(employee_name),id').limit(limit+1),page=rows.slice(0,limit),last=page.at(-1);
   const issuedSummary=q.includeSummary==='true'?await issuedPayrollSummary(tx,branchId,period.first,search?prefixPattern(search):undefined,employeeId):undefined;
   return {items:page.map(payslipView),...(issuedSummary?{issuedSummary}:{}),nextCursor:rows.length>limit&&last?encodeCursor(keys.cursor,binding,[last.name_key,last.id]):null};
  });
 }
 async detail(req:Request,value:unknown){const ref=id(value,'record');return this.auth.authorize(req.token,{actions:[PAY_VIEW],interactive:true},async(tx,a)=>{const row=await payslipRows(tx).where('id',ref).whereIn('branch_id',payrollReviewBranches(tx,a,PAY_VIEW).clearSelect().select('l.id')).first();if(!row)throw absent();return payslipView(row);});}
 async own(req:Request,input:unknown){
  const {limit,cursor}=pageInput(input,[]),keys=requireAdminKeys(this.env);
  return this.auth.authorize(req.token,{actions:ownActions,interactive:true},async(tx,a)=>{
   const emp=await employeePayrollSelf(tx,a),binding=cursorBinding(keys.cursor,a,'own-payslips',{employeeId:emp.employeeId,limit}),anchor=decodeCursor(keys.cursor,binding,cursor);
   const q=payslipRows(tx).where({employee_id:emp.employeeId});
   if(anchor)q.whereRaw('(period_start<?::date OR (period_start=?::date AND id>?::uuid))',[anchor[0],anchor[0],anchor[1]]);
   const rows=await q.orderBy('period_start','desc').orderBy('id').limit(limit+1),page=rows.slice(0,limit),last=page.at(-1);
   return {items:page.map(payslipView),nextCursor:rows.length>limit&&last?encodeCursor(keys.cursor,binding,[last.period_key,last.id]):null};
  });
 }
 async ownDetail(req:Request,value:unknown){const ref=id(value,'record');return this.auth.authorize(req.token,{actions:ownActions,interactive:true},async(tx,a)=>{const emp=await employeePayrollSelf(tx,a),row=await payslipRows(tx).where({id:ref,employee_id:emp.employeeId}).first();if(!row)throw absent();return payslipView(row);});}
}
