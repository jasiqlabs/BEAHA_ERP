import {noteWorkspaceChange} from '../../platform/workspace-changes.ts';
import {randomUUID} from 'node:crypto';
import {IdentityAuthService,requireAdminKeys,changeDigest,assertSamePayload,id,absent,stale,invalid,nextVersion,pageInput,cursorBinding,decodeCursor,encodeCursor,searchText,prefixPattern} from '../identity/public.ts';
import type {Tx,AuthorizedIdentity} from '../identity/public.ts';
import {payrollPolicyBranches,payrollPolicyBranch} from '../locations/public.ts';
import {parsePayrollPolicy} from './payroll-policy.ts';
import {automaticCalendarEditable,canChangeAutomaticCalendar} from './automatic-roster-activation.ts';
import type {PayrollPolicy} from './payroll-policy.ts';
import {payrollPeriodQuery,payrollPolicyInput} from './payroll-input.ts';
export const PAY_POLICY_VIEW='attendance.payroll_policy.view',PAY_POLICY_MANAGE='attendance.payroll_policy.manage';
type Request={token:unknown;csrf?:unknown};
async function businessToday(tx:Tx):Promise<string>{const r=await tx.raw("SELECT to_char(clock_timestamp() AT TIME ZONE 'Asia/Kolkata','YYYY-MM-DD') AS today");return String(r.rows[0].today);}
type Receipt={branch_id:string;result_ref:string;result_date:string;result_version:string;digest:Buffer};
const actions=[PAY_POLICY_VIEW,PAY_POLICY_MANAGE];
function code(e:unknown){return e&&typeof e==='object'&&'code'in e?String(e.code):'';}
function constraint(e:unknown){return e&&typeof e==='object'&&'constraint'in e?String(e.constraint):'';}
/** Read the current immutable revision; caller already holds current authorized branch scope. */
export async function currentPayrollPolicy(tx:Tx,branchId:string,year:number,month:number,periodStart:string,version?:string){
 const q=tx('attendance_payroll_policy').where({branch_id:branchId,period_start:periodStart});if(version!==undefined)q.where('version',version);
 const row=await q.orderBy('version','desc').select('version','deduction_base','late_deduction','grace_minutes','missing_clock_out','partial_month','salary_revision','automatic_roster',tx.raw('to_json(weekly_off_days) AS weekly_off_days'),tx.raw('to_json(holidays) AS holidays')).first();
 if(!row)return {version:'0',policy:null};
 const policy=parsePayrollPolicy({deductionBase:row.deduction_base,weeklyOffDays:row.weekly_off_days,holidays:row.holidays,lateDeduction:row.late_deduction,graceMinutes:row.grace_minutes,missingClockOut:row.missing_clock_out,partialMonth:row.partial_month,salaryRevision:row.salary_revision,...(row.automatic_roster?{automaticRoster:true}:{})},year,month);
 if(!policy)throw new Error('Invalid stored payroll policy');
 return {version:String(row.version),policy};
}
function values(p:PayrollPolicy){return {deduction_base:p.deductionBase,weekly_off_days:p.weeklyOffDays,holidays:p.holidays,late_deduction:p.lateDeduction,grace_minutes:p.graceMinutes,missing_clock_out:p.missingClockOut,partial_month:p.partialMonth,salary_revision:p.salaryRevision,automatic_roster:p.automaticRoster===true};}
async function receipt(tx:Tx,a:AuthorizedIdentity,key:string,digest?:Buffer){
 const row=await tx('attendance_operation').where({actor_id:a.user.id,action_key:PAY_POLICY_MANAGE,request_key:key,result_kind:'PAYROLL_POLICY'}).select('branch_id','result_ref','result_version','digest',tx.raw("to_char(result_date,'YYYY-MM-DD') AS result_date")).first() as Receipt|undefined;
 if(!row)return null;
 await payrollPolicyBranch(tx,a,PAY_POLICY_MANAGE,row.branch_id);
 if(digest)assertSamePayload(row.digest,digest);
 return {state:'CONFIRMED' as const,resultRef:row.result_ref,resultVersion:String(row.result_version),branchId:row.branch_id,resultDate:row.result_date};
}
export class PayrollPolicyService{
 constructor(private readonly auth:IdentityAuthService,private readonly env:Readonly<Record<string,string|undefined>>){}
 async branches(req:Request,input:unknown){
  const {q,limit,cursor}=pageInput(input,['search']),search=searchText(q.search),keys=requireAdminKeys(this.env);
  return this.auth.authorize(req.token,{actions:[PAY_POLICY_VIEW],interactive:true},async(tx,a)=>{
   const query=payrollPolicyBranches(tx,a,PAY_POLICY_VIEW),binding=cursorBinding(keys.cursor,a,'payroll-policy-branches',{search,limit}),anchor=decodeCursor(keys.cursor,binding,cursor);
   if(search)query.whereRaw("lower(l.name) LIKE lower(?) ESCAPE '!'",[prefixPattern(search)]);
   if(anchor)query.whereRaw('(lower(l.name),l.id) > (?,?::uuid)',anchor);
   const rows=await query.select(tx.raw('lower(l.name) AS name_key')).orderByRaw('lower(l.name),l.id').limit(limit+1) as {id:string;name:string;active:boolean;name_key:string}[];
   const page=rows.slice(0,limit),last=page.at(-1);
   return {items:page.map(({id,name,active})=>({id,name,active})),nextCursor:rows.length>limit&&last?encodeCursor(keys.cursor,binding,[last.name_key,last.id]):null};
  });
 }
 async settings(req:Request,branch:unknown,query:unknown){
  const branchId=id(branch,'branchId'),{year,month,period}=payrollPeriodQuery(query);
  return this.auth.authorize(req.token,{actions:[PAY_POLICY_VIEW],interactive:true},async(tx,a)=>{
   const location=await payrollPolicyBranch(tx,a,PAY_POLICY_VIEW,branchId),current=await currentPayrollPolicy(tx,branchId,year,month,period.first);
   const today=await businessToday(tx);
   return {branchId,branchName:location.name,year,month,...current,automaticRosterEditable:automaticCalendarEditable(period.first,today),allowedActions:a.actions.includes(PAY_POLICY_MANAGE)?actions:[PAY_POLICY_VIEW]};
  });
 }
 async save(req:Request,branch:unknown,query:unknown,body:unknown){
  const branchId=id(branch,'branchId'),{year,month,period}=payrollPeriodQuery(query),x=payrollPolicyInput(body,year,month);
  const hash=changeDigest(requireAdminKeys(this.env).operation,PAY_POLICY_MANAGE,branchId,{...x,periodStart:period.first});
  try{return await this.auth.authorize(req.token,{actions,mutation:true,csrf:req.csrf},async(tx,a)=>{
   await payrollPolicyBranch(tx,a,PAY_POLICY_MANAGE,branchId,true);
   const previous=await receipt(tx,a,x.requestKey,hash);if(previous)return previous;
   const current=await currentPayrollPolicy(tx,branchId,year,month,period.first);
   if(current.version!==x.expectedVersion)throw stale();
   if(!canChangeAutomaticCalendar(period.first,await businessToday(tx),current.policy,x.policy))throw invalid('policy','Automatic schedules and their calendar are locked once the payroll month starts. Choose a future month.');
   const version=nextVersion(current.version);
   await tx('attendance_payroll_policy').insert({branch_id:branchId,period_start:period.first,version,...values(x.policy),recorded_by:a.user.id});
   await tx('attendance_audit').insert({id:randomUUID(),actor_id:a.user.id,branch_id:branchId,event_key:PAY_POLICY_MANAGE,target_ref:branchId,request_key:x.requestKey,safe_changes:JSON.stringify({period:period.first,version,policyChanged:true,...(x.policy.automaticRoster?{automaticRoster:true}:{}),policyVersion:a.policyVersion})});
   await tx('attendance_operation').insert({actor_id:a.user.id,action_key:PAY_POLICY_MANAGE,request_key:x.requestKey,branch_id:branchId,digest:hash,result_kind:'PAYROLL_POLICY',result_ref:branchId,result_date:period.first,result_version:version});
 noteWorkspaceChange(tx,branchId,'payrollPolicy');
   return {state:'CONFIRMED' as const,resultRef:branchId,resultVersion:version,branchId,resultDate:period.first};
  });}catch(e){
   if(code(e)==='23505'&&constraint(e)==='attendance_operation_pkey')return this.auth.authorize(req.token,{actions,interactive:true},async(tx,a)=>{const previous=await receipt(tx,a,x.requestKey,hash);if(!previous)throw stale();return previous;});
   if(code(e)==='23505'&&constraint(e)==='attendance_payroll_policy_pkey')throw stale();
   if(code(e)==='23514'&&constraint(e)==='attendance_automatic_calendar_locked')throw invalid('policy','Automatic schedules and their calendar are locked once the payroll month starts. Choose a future month.');
   throw e;
  }
 }
 async operation(req:Request,key:unknown){
  const requestKey=id(key,'requestKey');
  return this.auth.authorize(req.token,{actions,interactive:true},async(tx,a)=>{const result=await receipt(tx,a,requestKey);if(!result)throw absent();return result;});
 }
}
