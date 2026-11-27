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
 return {id:profile.id as string,branchId:branch.id,branchName:branch.name,employeeName:actor.user.display_name};
}
