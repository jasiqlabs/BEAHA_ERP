import type {Tx,AuthorizedIdentity} from '../identity/public.ts';
import {denied,requireActions,payrollEmployeeAccounts,prefixPattern} from '../identity/public.ts';
import {payrollReviewBranch} from '../locations/public.ts';
import {payrollEligibleInterval} from './payroll-eligibility.ts';
import type {PayrollLifecycleEvent} from './payroll-eligibility.ts';
const LIFE=['employees.create','employees.edit','employees.change_status'];
const BEFORE="e.occurred_at < (?::date::timestamp AT TIME ZONE 'Asia/Kolkata')";
const AFTER="e.occurred_at >= (?::date::timestamp AT TIME ZONE 'Asia/Kolkata')";
const THROUGH="e.occurred_at < ((?::date + interval '1 day') AT TIME ZONE 'Asia/Kolkata')";
type Profile={id:string;version:string;name:string;name_key:string};
type Options={branchId:string;dates:readonly string[];mode:'START'|'END'|null;search?:string;employeeId?:string;anchor?:[string,string];limit:number};
type Salary={baseMonthlyMinor:string;deductionBasisPoints:number;allowedAbsenceDays:number;profileVersion:string;recordedAt:string};
type Result={employeeId:string;employeeName:string;profileVersion:string;employment:{eligibleFrom:string;eligibleTo:string}|null;salary:Salary|null};
type AuditRow={employee_id:string;branch_id:string;business_date:string;event:PayrollLifecycleEvent['event'];active_before:boolean|undefined;active_after:boolean|undefined};
function candidates(tx:Tx,o:Options,first:string,last:string){
 const q=tx('employees_profile as p').whereRaw("p.created_at < ((?::date + interval '1 day') AT TIME ZONE 'Asia/Kolkata')",[last]);
 q.where(function(){
  this.whereExists(tx('employees_audit as e').select(tx.raw('1')).whereRaw('e.employee_id=p.id').whereIn('e.event_key',LIFE).where('e.branch_id',o.branchId).whereRaw(AFTER,[first]).whereRaw(THROUGH,[last]))
  .orWhereExists(tx('employees_audit as e').select(tx.raw('1')).whereRaw('e.employee_id=p.id').whereIn('e.event_key',LIFE).where('e.branch_id',o.branchId).whereRaw(BEFORE,[first])
   .whereNotExists(tx('employees_audit as later').select(tx.raw('1')).whereRaw('later.employee_id=e.employee_id').whereIn('later.event_key',LIFE).whereRaw("later.occurred_at < (?::date::timestamp AT TIME ZONE 'Asia/Kolkata')",[first]).whereRaw('(later.occurred_at,later.id)>(e.occurred_at,e.id)')))
  .orWhere(function(){this.where('p.branch_id',o.branchId).whereNotExists(tx('employees_audit as e').select(tx.raw('1')).whereRaw('e.employee_id=p.id').whereIn('e.event_key',LIFE));});
 });
 if(o.employeeId)q.where('p.id',o.employeeId);return q;
}
/** Current authorization and actual historical branch facts, no foreign-owner private queries. */
export async function employeePayrollPage(tx:Tx,a:AuthorizedIdentity,o:Options){
 requireActions(a,'attendance.payroll.view');
 if(!Number.isInteger(o.limit)||o.limit<1||o.limit>50||o.dates.length<28||o.dates.length>31)throw denied();
 await payrollReviewBranch(tx,a,'attendance.payroll.view',o.branchId);
 const first=o.dates[0]!,last=o.dates[o.dates.length-1]!;
 const q=candidates(tx,o,first,last),accounts=payrollEmployeeAccounts(tx,a,q.clone().clearSelect().select('p.user_id'));
 const pageQuery=q.join(accounts.as('u'),'u.user_id','p.user_id').select('p.id','p.version','u.name','u.name_key');
 if(o.search)pageQuery.whereRaw("u.name_key LIKE lower(?) ESCAPE '!'",[prefixPattern(o.search)]);
 if(o.anchor)pageQuery.whereRaw('(u.name_key,p.id) > (?,?::uuid)',o.anchor);
 const rows=await pageQuery.orderBy('u.name_key').orderBy('p.id').limit(o.limit+1) as Profile[],page=rows.slice(0,o.limit),tail=page.at(-1);
 const nextAnchor: [string,string]|null=rows.length>o.limit&&tail?[tail.name_key,tail.id]:null;
 const results:Result[]=page.map(p=>({employeeId:p.id,employeeName:p.name,profileVersion:String(p.version),employment:null,salary:null}));
 if(!o.mode||!page.length)return {items:results,nextAnchor};
 const ids=page.map(p=>p.id);
 const stats=await tx('employees_audit as e').join('employees_profile as p','p.id','e.employee_id').whereIn('e.employee_id',ids).whereIn('e.event_key',LIFE).groupBy('e.employee_id','p.version','p.created_at')
 .select('e.employee_id',tx.raw(`(count(*)=p.version AND count(DISTINCT e.occurred_at)=count(*) AND count(*) FILTER(WHERE e.event_key='employees.create')=1
 AND min(e.occurred_at)=p.created_at AND min(e.occurred_at) FILTER(WHERE e.event_key='employees.create')=p.created_at
 AND bool_and(coalesce(CASE e.event_key WHEN 'employees.create' THEN e.redacted_changes->>'event'='created'
 WHEN 'employees.edit' THEN e.redacted_changes->>'event' IN ('profile_updated','reassigned')
 WHEN 'employees.change_status' THEN e.redacted_changes->>'event'='status_changed' AND jsonb_typeof(e.redacted_changes->'active'->'before')='boolean' AND jsonb_typeof(e.redacted_changes->'active'->'after')='boolean' AND e.redacted_changes->'active'->'before'<>e.redacted_changes->'active'->'after'
 ELSE false END,false))) AS verified`)) as {employee_id:string;verified:boolean}[];
 const before=await tx('employees_audit as e').whereIn('e.employee_id',ids).whereIn('e.event_key',LIFE).whereRaw(BEFORE,[first]).distinctOn('e.employee_id').select('e.employee_id','e.branch_id').orderBy('e.employee_id').orderBy('e.occurred_at','desc').orderBy('e.id','desc') as {employee_id:string;branch_id:string}[];
 const statuses=await tx('employees_audit as e').whereIn('e.employee_id',ids).where('e.event_key','employees.change_status').whereRaw(BEFORE,[first]).distinctOn('e.employee_id').select('e.employee_id',tx.raw("e.redacted_changes->'active'->'after' AS active")).orderBy('e.employee_id').orderBy('e.occurred_at','desc').orderBy('e.id','desc') as {employee_id:string;active:boolean}[];
 const monthQuery=tx('employees_audit as e').whereIn('e.employee_id',ids).whereIn('e.event_key',LIFE).whereRaw(AFTER,[first]).whereRaw(THROUGH,[last])
 .select('e.employee_id','e.branch_id',tx.raw("to_char(e.occurred_at AT TIME ZONE 'Asia/Kolkata','YYYY-MM-DD') AS business_date"),tx.raw("e.redacted_changes->>'event' AS event"),tx.raw("e.redacted_changes->'active'->'before' AS active_before"),tx.raw("e.redacted_changes->'active'->'after' AS active_after"),tx.raw('row_number() OVER(PARTITION BY e.employee_id ORDER BY e.occurred_at,e.id) AS sequence'));
 const events=await tx.from(monthQuery.as('m')).where('sequence','<=',65).orderBy('employee_id').orderBy('sequence') as AuditRow[];
 const verified=new Map(stats.map(x=>[x.employee_id,x.verified])),prior=new Map(before.map(x=>[x.employee_id,x.branch_id])),active=new Map(statuses.map(x=>[x.employee_id,x.active])),group=new Map<string,PayrollLifecycleEvent[]>();
 for(const e of events){const v:PayrollLifecycleEvent={date:e.business_date,branchId:e.branch_id,event:e.event,...(e.event==='status_changed'?{activeBefore:e.active_before,activeAfter:e.active_after}:{})};const g=group.get(e.employee_id)??[];g.push(v);group.set(e.employee_id,g);}
 for(const x of results){const branch=prior.get(x.employeeId);x.employment=payrollEligibleInterval({branchId:o.branchId,dates:o.dates,historyVerified:verified.get(x.employeeId)===true,prior:branch?{branchId:branch,active:active.get(x.employeeId)??true}:null,events:group.get(x.employeeId)??[]});}
 const eligible=results.filter(x=>x.employment!==null);
 if(eligible.length){
  const requested=eligible.flatMap(x=>[x.employeeId,o.mode==='START'?x.employment!.eligibleFrom:x.employment!.eligibleTo]);
  const result=await tx.raw(`WITH requested(employee_id,cutoff) AS (VALUES ${eligible.map(()=> '(?::uuid,?::date)').join(',')})
 SELECT q.employee_id,s.profile_version,s.base_monthly_minor,s.deduction_basis_points,s.allowed_absence_days,s.recorded_at
 FROM requested q JOIN LATERAL(SELECT r.* FROM employees_salary_revision r WHERE r.employee_id=q.employee_id
 AND r.recorded_at < ((q.cutoff+interval '1 day') AT TIME ZONE 'Asia/Kolkata') ORDER BY r.recorded_at DESC,r.profile_version DESC LIMIT 1) s ON true
 WHERE s.branch_id=?::uuid`,[...requested,o.branchId]);
  const salary=new Map<string,Salary>((result.rows as {employee_id:string;profile_version:string;base_monthly_minor:string;deduction_basis_points:number;allowed_absence_days:number;recorded_at:Date}[]).map(s=>[s.employee_id,{profileVersion:String(s.profile_version),baseMonthlyMinor:String(s.base_monthly_minor),deductionBasisPoints:s.deduction_basis_points,allowedAbsenceDays:s.allowed_absence_days,recordedAt:s.recorded_at.toISOString()}]));
  for(const x of eligible)x.salary=salary.get(x.employeeId)??null;
 }
 return {items:results,nextAnchor};
}
