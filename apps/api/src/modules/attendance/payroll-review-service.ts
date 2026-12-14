import {IdentityAuthService,requireAdminKeys,changeDigest,id,absent,pageInput,cursorBinding,decodeCursor,encodeCursor,searchText,prefixPattern,invalid} from '../identity/public.ts';
import type {Tx,AuthorizedIdentity} from '../identity/public.ts';
import {payrollReviewBranches,payrollReviewBranch,payrollCompanyLabel} from '../locations/public.ts';
import {employeePayrollPage} from '../employees/public.ts';
import {calculatePayroll,payrollMonth} from './payroll-policy.ts';
import type {PayrollDay,PayrollBlock,PayrollPolicy} from './payroll-policy.ts';
import {payrollPeriodQuery,payrollReviewInput} from './payroll-input.ts';
import {currentPayrollPolicy} from './payroll-policy-service.ts';
import {automaticCalendarRows} from './automatic-roster-read.ts';
import type {CalendarRow} from './automatic-roster-read.ts';
import {issuedCalculation,issuedForEmployee,payslipRows,payslipView,issuedPayrollSummary} from './payroll-issued-read.ts';
export const PAY_VIEW='attendance.payroll.view',PAY_REVIEW='attendance.payroll.review';
type Request={token:unknown;csrf?:unknown};
type Period=NonNullable<ReturnType<typeof payrollMonth>>;
type Employee=Awaited<ReturnType<typeof employeePayrollPage>>['items'][number];
type Mark={employee_id:string;branch_id:string;business_date:string;captured_at:Date;clocked_out_at:Date|null;roster_scheduled:boolean|null;work_start_snapshot:string|null};
type Roster={employee_id:string;branch_id:string;business_date:string;scheduled:boolean;start_time:string|null};
type Calculation=ReturnType<typeof calculatePayroll>;
type Evaluated={employee:Employee;days:PayrollDay[];calculation:Calculation};
const blocked=(reason:PayrollBlock):Calculation=>({state:'BLOCKED',reason});
function group<T extends {employee_id:string}>(rows:T[]){const by=new Map<string,T[]>();for(const row of rows){const list=by.get(row.employee_id)??[];list.push(row);by.set(row.employee_id,list);}return by;}
async function today(tx:Tx){const r=await tx.raw("SELECT to_char(clock_timestamp() AT TIME ZONE 'Asia/Kolkata','YYYY-MM-DD') AS today");return String(r.rows[0].today);}
function evaluate(employee:Employee,branchId:string,year:number,month:number,period:Period,date:string,policy:PayrollPolicy|null,roster:Roster[],marks:Mark[],automatic:CalendarRow[]):Evaluated{
 const common={year,month,today:date,branchId,employment:employee.employment,salary:employee.salary,policy};
 if(!employee.employment||!employee.salary||!policy||date<=period.last)return {employee,days:[],calculation:calculatePayroll({...common,days:[]})};
 const eligible=new Set(period.dates.filter(d=>d>=employee.employment!.eligibleFrom&&d<=employee.employment!.eligibleTo));
 const r=new Map(roster.map(v=>[v.business_date,v])),m=new Map(marks.map(v=>[v.business_date,v]));
 if(r.size!==roster.length||m.size!==marks.length||roster.some(v=>v.branch_id!==branchId||!period.dates.includes(v.business_date))||marks.some(v=>v.branch_id!==branchId||!eligible.has(v.business_date)))return {employee,days:[],calculation:blocked('INVALID_FACTS')};
 const derived=new Map(automatic.map(v=>[v.business_date,v]));
 if(derived.size!==automatic.length||automatic.some(v=>v.branch_id!==branchId||!period.dates.includes(v.business_date)))return {employee,days:[],calculation:blocked('INVALID_FACTS')};
 const days:PayrollDay[]=[...eligible].map(d=>{const mark=m.get(d),schedule=r.get(d)??derived.get(d);return {date:d,branchId,scheduled:mark?mark.roster_scheduled:schedule?.scheduled??null,workStart:mark?mark.work_start_snapshot:schedule?.start_time??null,clockInAt:mark?mark.captured_at.toISOString():null,clockOutAt:mark?.clocked_out_at?.toISOString()??null};});
 return {employee,days,calculation:calculatePayroll({...common,days})};
}
/** Bounded actual month facts, never return foreign branch or private image data. */
async function evaluatePage(tx:Tx,employees:Employee[],branchId:string,year:number,month:number,period:Period,date:string,policy:PayrollPolicy|null){
 const ids=policy&&date>period.last?employees.filter(x=>x.employment&&x.salary).map(x=>x.employeeId):[];
 const roster=ids.length?await tx('attendance_roster as r').whereIn('r.employee_id',ids).whereBetween('r.business_date',[period.first,period.last])
 .select('r.employee_id','r.branch_id','r.scheduled','r.start_time',tx.raw("to_char(r.business_date,'YYYY-MM-DD') AS business_date")) as Roster[]:[];
 const marks=ids.length?await tx('attendance_mark as m').leftJoin('attendance_clock_out as o','o.mark_id','m.id').whereIn('m.employee_id',ids).whereBetween('m.business_date',[period.first,period.last])
 .select('m.employee_id','m.branch_id','m.captured_at','m.roster_scheduled','m.work_start_snapshot','o.captured_at as clocked_out_at',tx.raw("to_char(m.business_date,'YYYY-MM-DD') AS business_date")) as Mark[]:[];
 const byRoster=group(roster),byMark=group(marks),byAutomatic=group(policy?.automaticRoster?await automaticCalendarRows(tx,branchId,ids,period.first,period.last):[]);
 return employees.map(e=>evaluate(e,branchId,year,month,period,date,policy,byRoster.get(e.employeeId)??[],byMark.get(e.employeeId)??[],byAutomatic.get(e.employeeId)??[]));
}
function rowView(v:Evaluated){return {employeeId:v.employee.employeeId,employeeName:v.employee.employeeName,eligibleFrom:v.employee.employment?.eligibleFrom??null,eligibleTo:v.employee.employment?.eligibleTo??null,calculation:v.calculation};}
/** Reusable authoritative review under already authorized transaction. Issue must recompute this exact snapshot. */
export async function payrollReviewFacts(tx:Tx,a:AuthorizedIdentity,branchId:string,employeeId:string,year:number,month:number,key:Buffer){
 const period=payrollMonth(year,month);if(!period)throw absent();
 const branch=await payrollReviewBranch(tx,a,PAY_REVIEW,branchId,true),date=await today(tx),current=await currentPayrollPolicy(tx,branchId,year,month,period.first);
 const page=await employeePayrollPage(tx,a,{branchId,dates:period.dates,mode:date>period.last?current.policy?.salaryRevision??null:null,employeeId,limit:1});
 if(!page.items.length)throw absent();
 const v=(await evaluatePage(tx,page.items,branchId,year,month,period,date,current.policy))[0];if(!v)throw absent();
 const company=await payrollCompanyLabel(tx,a,branchId);
 const reviewFingerprint=v.calculation.state==='READY'?changeDigest(key,PAY_REVIEW,employeeId,{actorId:a.user.id,authorizationVersion:a.policyVersion,branchId,branchName:branch.name,periodStart:period.first,employee:v.employee,policyVersion:current.version,policy:current.policy,days:v.days,calculation:v.calculation,company}).toString('hex'):null;
 return {view:{branchId,branchName:branch.name,year,month,...rowView(v),policy:current.policy,policyVersion:current.version,companyName:company?.name??null,reviewFingerprint},salaryProfileVersion:v.employee.salary?.profileVersion??null};
}
export class PayrollReviewService{
 constructor(private readonly auth:IdentityAuthService,private readonly env:Readonly<Record<string,string|undefined>>){}
 async branches(req:Request,input:unknown){
  const {q,limit,cursor}=pageInput(input,['search']),search=searchText(q.search),keys=requireAdminKeys(this.env);
  return this.auth.authorize(req.token,{actions:[PAY_VIEW],interactive:true},async(tx,a)=>{
   const query=payrollReviewBranches(tx,a,PAY_VIEW),binding=cursorBinding(keys.cursor,a,'payroll-review-branches',{search,limit}),anchor=decodeCursor(keys.cursor,binding,cursor);
   if(search)query.whereRaw("lower(l.name) LIKE lower(?) ESCAPE '!'",[prefixPattern(search)]);
   if(anchor)query.whereRaw('(lower(l.name),l.id) > (?,?::uuid)',anchor);
   const rows=await query.select(tx.raw('lower(l.name) AS name_key')).orderByRaw('lower(l.name),l.id').limit(limit+1) as {id:string;name:string;active:boolean;name_key:string}[];
   const page=rows.slice(0,limit),last=page.at(-1);
   return {items:page.map(({id,name,active})=>({id,name,active})),nextCursor:rows.length>limit&&last?encodeCursor(keys.cursor,binding,[last.name_key,last.id]):null};
  });
 }
 async list(req:Request,input:unknown){
  const {q,limit,cursor}=pageInput(input,['branchId','year','month','search','employeeId','includeSummary']),branchId=id(q.branchId,'branchId'),{year,month,period}=payrollPeriodQuery({year:q.year,month:q.month}),search=searchText(q.search),employeeId=q.employeeId===undefined?undefined:id(q.employeeId,'employeeId'),keys=requireAdminKeys(this.env);
  if(q.includeSummary!==undefined&&q.includeSummary!=='true'&&q.includeSummary!=='false')throw invalid('includeSummary','Choose whether to include totals.');
  return this.auth.authorize(req.token,{actions:[PAY_VIEW],interactive:true},async(tx,a)=>{
   const branch=await payrollReviewBranch(tx,a,PAY_VIEW,branchId,true),date=await today(tx),current=await currentPayrollPolicy(tx,branchId,year,month,period.first);
   const binding=cursorBinding(keys.cursor,a,'payroll-list',{branchId,year,month,search,employeeId:employeeId??null,policyVersion:current.version,limit}),anchor=decodeCursor(keys.cursor,binding,cursor);
   const page=await employeePayrollPage(tx,a,{branchId,dates:period.dates,mode:date>period.last?current.policy?.salaryRevision??null:null,search,employeeId,anchor,limit});
   const ids=page.items.map(x=>x.employeeId),issued=ids.length?await payslipRows(tx).where({branch_id:branchId,period_start:period.first}).whereIn('employee_id',ids):[];
   const byEmployee=new Map(issued.map(r=>[r.employee_id,r]));
   const values=await evaluatePage(tx,page.items.filter(e=>!byEmployee.has(e.employeeId)),branchId,year,month,period,date,current.policy);
   const byUnissued=new Map(values.map(v=>[v.employee.employeeId,v]));
   const items=page.items.map(e=>{const slip=byEmployee.get(e.employeeId);if(slip)return {employeeId:slip.employee_id,employeeName:slip.employee_name,eligibleFrom:slip.eligible_from_key,eligibleTo:slip.eligible_to_key,calculation:issuedCalculation(slip),issuedPayslipId:slip.id};const v=byUnissued.get(e.employeeId);if(!v)throw new Error('Payroll review row unavailable');return rowView(v);});
   const issuedSummary=q.includeSummary==='true'?await issuedPayrollSummary(tx,branchId,period.first,undefined,employeeId):undefined;
   return {branchId,branchName:branch.name,year,month,items,...(issuedSummary?{issuedSummary}:{}),nextCursor:page.nextAnchor?encodeCursor(keys.cursor,binding,page.nextAnchor):null,allowedActions:[PAY_VIEW,...(a.actions.includes(PAY_REVIEW)?[PAY_REVIEW,...(a.actions.includes('attendance.payroll.issue')?['attendance.payroll.issue']:[])]:[])]};
  });
 }
 async review(req:Request,body:unknown){
  const x=payrollReviewInput(body),keys=requireAdminKeys(this.env);
  return this.auth.authorize(req.token,{actions:[PAY_VIEW,PAY_REVIEW],mutation:true,csrf:req.csrf},async(tx,a)=>{
   await payrollReviewBranch(tx,a,PAY_REVIEW,x.branchId,true);
   const period=payrollMonth(x.year,x.month)!;
   const issued=await issuedForEmployee(tx,x.branchId,x.employeeId,period.first);
   if(issued){const slip=payslipView(issued),stored=await currentPayrollPolicy(tx,x.branchId,x.year,x.month,period.first,String(issued.policy_version));if(!stored.policy)throw new Error('Issued payroll policy unavailable');return {branchId:x.branchId,branchName:slip.branchName,year:x.year,month:x.month,employeeId:x.employeeId,employeeName:slip.employeeName,eligibleFrom:slip.eligibleFrom,eligibleTo:slip.eligibleTo,calculation:slip.calculation,companyName:slip.companyName,policy:stored.policy,policyVersion:stored.version,reviewFingerprint:null,issuedPayslipId:slip.id};}
   return (await payrollReviewFacts(tx,a,x.branchId,x.employeeId,x.year,x.month,keys.operation)).view;
  });
 }
}
