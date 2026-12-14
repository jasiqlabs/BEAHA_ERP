/** Delivered employee owner resolver: downstream consumers cannot read private rows. */
import type {AuthorizedIdentity,Tx} from '../identity/public.ts';
import {denied,requireActions,employeeIdentityProjection} from '../identity/public.ts';
import {employeeBranch,employeeBranchUsers} from '../locations/public.ts';
import {employeePortalSelf} from './employee-portal.ts';
export async function resolveEmployee(actor:AuthorizedIdentity,userId:string,branchId:string,purpose:'employees.lookup'|'employees.portal.access',tx:Tx){
 requireActions(actor,purpose);
 if(purpose==='employees.portal.access'){
  if(actor.user.id!==userId)throw denied();
  const current=await employeePortalSelf(tx,userId);
  if(!current)return null;
  const profile=await tx('employees_profile').where({id:current.profileId,branch_id:branchId,active:true}).first('id');
  return profile?{profileId:current.profileId,branchId,active:true,eligible:true}:null;
 }
 if(purpose!=='employees.lookup')throw denied();
 await employeeBranch(tx,actor,purpose,branchId,true);
 const profile=await tx('employees_profile').where({user_id:userId,branch_id:branchId,active:true}).whereIn('user_id',employeeBranchUsers(tx,actor,purpose,branchId)).first('id');
 if(!profile)return null;
 const users=tx('employees_profile').where({id:profile.id}).select('user_id');
 const account=await employeeIdentityProjection(tx,actor,purpose,users,'',true).first('u.id');
 return account?{profileId:profile.id as string,branchId,active:true,eligible:true}:null;
}

import {attendanceEligibleAccounts,absent} from '../identity/public.ts';
import {attendanceBranches,attendanceBranch,attendanceBranchUsers} from '../locations/public.ts';
type RosterPurpose='attendance.roster.view'|'attendance.roster.manage';
/** The owner exposes only eligible profile identifiers and names, not private account records. */
export function attendanceRosterProfiles(tx:Tx,actor:AuthorizedIdentity,action:RosterPurpose,branchId:string){
 requireActions(actor,action);
 const permitted=attendanceBranchUsers(tx,actor,action,branchId);
 const eligible=attendanceEligibleAccounts(tx,actor,action,permitted);
 return tx('employees_profile as p').join(eligible.as('u'),'u.user_id','p.user_id')
 .where({'p.branch_id':branchId,'p.active':true})
 .whereIn('p.branch_id',attendanceBranches(tx,actor,action).clearSelect().select('l.id'))
 .select('p.id','p.branch_id as branchId','u.name');
}
/** Find a current eligible profile without trusting a client-supplied branch.
 * Policy guard protects profile/grant eligibility while acquiring the branch first.
 */
export async function attendanceRosterTarget(tx:Tx,actor:AuthorizedIdentity,action:RosterPurpose,profileId:string,lock=false){
 requireActions(actor,action);
 const hint=await tx('employees_profile').where({id:profileId,active:true})
 .whereIn('branch_id',attendanceBranches(tx,actor,action).clearSelect().select('l.id')).first('branch_id');
 if(!hint)throw absent();
 const branch=await attendanceBranch(tx,actor,action,hint.branch_id,lock);
 const profile=await attendanceRosterProfiles(tx,actor,action,branch.id).where('p.id',profileId).first() as {id:string;branchId:string;name:string}|undefined;
 if(!profile)throw absent();
 if(lock){
  const locked=await tx('employees_profile').where({id:profileId,branch_id:branch.id,active:true}).forShare().first('id');
  if(!locked)throw absent();
 }
 return {...profile,branchName:branch.name};
}

import {attendanceOwnBranch} from '../locations/public.ts';
/** Session-derived active employee only; shared identity policy guard held by caller.
 * Branch row is locked first so even creation of missing settings serializes with marks.
 */
export async function attendanceOwnEmployee(tx:Tx,actor:AuthorizedIdentity,lock=false){
 requireActions(actor,'employees.portal.access','attendance.own.mark');
 if(actor.role.protected)throw denied();
 const hint=await tx('employees_profile').where({user_id:actor.user.id,active:true}).first('id','branch_id');
 if(!hint)throw denied();
 const branch=await attendanceOwnBranch(tx,actor,hint.branch_id,lock);
 const q=tx('employees_profile').where({id:hint.id,user_id:actor.user.id,branch_id:branch.id,active:true}).select('id');
 const profile=await (lock?q.forShare():q).first();
 if(!profile)throw denied();
 const work=await tx('employees_salary_revision').where({employee_id:profile.id}).orderBy('profile_version','desc').first('working_start');
 return {id:profile.id as string,branchId:branch.id,branchName:branch.name,employeeName:actor.user.display_name,workStart:work?String(work.working_start):null};
}

import {attendanceReportAccounts} from '../identity/public.ts';
import {attendanceReportGrants,ownAttendanceBranchLabels,attendanceReportBranches} from '../locations/public.ts';
/** History remains session-self-only across reassignments if current portal is eligible. */
export async function attendanceOwnHistoryEmployee(tx:Tx,actor:AuthorizedIdentity){
 requireActions(actor,'employees.portal.access','attendance.own.history');
 if(actor.role.protected)throw denied();
 const p=await employeePortalSelf(tx,actor.user.id);if(!p)throw denied();
 return {id:p.profileId,employeeName:actor.user.display_name,branchName:p.branchName};
}
export async function attendanceOwnHistoryLabels(tx:Tx,actor:AuthorizedIdentity,refs:readonly string[]){
 await attendanceOwnHistoryEmployee(tx,actor);return ownAttendanceBranchLabels(tx,actor,refs);
}
/** Current roster candidates have active account/profile and explicit branch grant. */
export function attendanceCurrentReportProfiles(tx:Tx,actor:AuthorizedIdentity,branches:readonly string[]|undefined,action:'attendance.records.view'|'reports.attendance.view'|'reports.workforce.view'='attendance.records.view'){
 if(action!=='attendance.records.view'&&action!=='reports.attendance.view'&&action!=='reports.workforce.view')throw denied();requireActions(actor,action);
 const grants=attendanceReportGrants(tx,actor,branches,action);
 const accounts=attendanceReportAccounts(tx,actor,grants.clone().clearSelect().select('g.user_id'),true,action);
 return tx('employees_profile as p').join(grants.as('g'),'g.user_id','p.user_id').join(accounts.as('u'),'u.user_id','p.user_id')
  .where('p.active',true).whereRaw('p.branch_id = g.location_id').select('p.id','p.branch_id');
}
/** Only already scope-filtered record page profile references; historical disabled employees retain names. */
export async function attendanceReportNames(tx:Tx,actor:AuthorizedIdentity,refs:readonly string[],action:'attendance.records.view'|'reports.attendance.view'='attendance.records.view'){
 if(action!=='attendance.records.view'&&action!=='reports.attendance.view')throw denied();requireActions(actor,action);
 if(refs.length>50)throw denied();
 const ids=[...new Set(refs)];if(!ids.length)return new Map<string,string>();
 const profiles=tx('employees_profile').whereIn('id',ids);
 const accounts=attendanceReportAccounts(tx,actor,profiles.clone().select('user_id'),false,action);
 const rows=await tx('employees_profile as p').join(accounts.as('u'),'u.user_id','p.user_id').whereIn('p.id',ids).select('p.id','u.name') as {id:string;name:string}[];
 return new Map(rows.map(r=>[r.id,r.name]));
}

export {employeePayrollPage} from './payroll-projection.ts';

/** Current portal eligibility, own historical slips only; no caller-supplied employee reference. */
export async function employeePayrollSelf(tx:Tx,actor:AuthorizedIdentity){
 requireActions(actor,'employees.portal.access','attendance.own.payslips');
 if(actor.role.protected)throw denied();
 const profile=await employeePortalSelf(tx,actor.user.id);if(!profile)throw denied();return {employeeId:profile.profileId};
}

import {leadEligibleAccounts} from '../identity/public.ts';
import {leadEligibleBranchUsers,leadAssignmentBranch} from '../locations/public.ts';
/** Current profile, account, explicit branch and lead permissions; no HR fields. */
function eligibleLeadProfiles(tx:Tx,a:AuthorizedIdentity,branchId:string){
 const accounts=leadEligibleAccounts(tx,a,leadEligibleBranchUsers(tx,a,branchId));
 return tx('employees_profile as p').join(accounts.as('u'),'u.user_id','p.user_id').where({'p.branch_id':branchId,'p.active':true}).select('p.id','u.name');
}
export async function leadAssignmentOptions(tx:Tx,a:AuthorizedIdentity,branchId:string,search:string){
 requireActions(a,'leads.view','leads.assign');await leadAssignmentBranch(tx,a,branchId);
 const q=eligibleLeadProfiles(tx,a,branchId);
 if(search)q.whereRaw("lower(u.name) LIKE lower(?) ESCAPE '!'",[search.replace(/[!%_]/g,'!$&')+'%']);
 return q.orderBy('u.name').orderBy('p.id').limit(50) as PromiseLike<{id:string;name:string}[]>;
}
export async function leadAssignmentTarget(tx:Tx,a:AuthorizedIdentity,branchId:string,employeeId:string){
 requireActions(a,'leads.view','leads.assign');await leadAssignmentBranch(tx,a,branchId);
 const row=await eligibleLeadProfiles(tx,a,branchId).where('p.id',employeeId).forShare('p').first() as {id:string;name:string}|undefined;
 return row??null;
}
/** Only a previously scope-checked stored lead assignee, not a public employee directory. */
export async function leadAssigneeActive(tx:Tx,a:AuthorizedIdentity,branchId:string,employeeId:string){
 requireActions(a,'leads.view');return !!await eligibleLeadProfiles(tx,a,branchId).where('p.id',employeeId).first();
}

/** Only profile names linked to the attendance owner's already scoped fact projection. */
export function attendanceReportChoiceNames(tx:Tx,a:AuthorizedIdentity,ids:ReturnType<Tx['queryBuilder']>){
 requireActions(a,'reports.attendance.view');
 const profiles=tx('employees_profile').whereIn('id',ids);
 const accounts=attendanceReportAccounts(tx,a,profiles.clone().select('user_id'),false,'reports.attendance.view');
 return tx('employees_profile as p').join(accounts.as('u'),'u.user_id','p.user_id').whereIn('p.id',ids.clone()).select('p.id','u.name as label');
}

export {workforceReport} from './workforce-report.ts';

/** Candidate historical employee/workplace pairs, only under actor's report branch authorization. Actual date eligibility is rechecked by the immutable evidence projection. */
export function attendanceHistoricalScheduleProfiles(tx:Tx,actor:AuthorizedIdentity,branches:ReturnType<typeof attendanceReportBranches>,action:'attendance.records.view'|'reports.attendance.view',employeeId?:string){
 requireActions(actor,action);
 const permitted=branches.clone().clearSelect().select('l.id');
 const q=tx('employees_audit as e').whereIn('e.branch_id',permitted).whereIn('e.event_key',['employees.create','employees.edit','employees.change_status']);
 if(employeeId)q.where('e.employee_id',employeeId);
 const accounts=attendanceReportAccounts(tx,actor,tx('employees_profile as p').whereIn('p.id',q.clone().select('e.employee_id')).select('p.user_id'),false,action);
 return q.join('employees_profile as p','p.id','e.employee_id').join(accounts.as('u'),'u.user_id','p.user_id').distinct('e.employee_id as id','e.branch_id');
}
