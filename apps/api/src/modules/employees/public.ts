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
