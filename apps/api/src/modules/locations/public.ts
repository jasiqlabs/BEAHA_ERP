export {resolveScope} from './location-policy.ts';
export type {ScopeMode} from './location-policy.ts';

import {limitLocations,scopedLocation} from './location-policy.ts';
import {denied,invalid,requireActions} from '../identity/public.ts';
import type {AuthorizedIdentity,Tx} from '../identity/public.ts';
function employeeAction(actor:AuthorizedIdentity,action:string){
 if(!['employees.view','employees.create','employees.edit'].includes(action))throw denied();requireActions(actor,action);
}
/** Branch-only projection, scoped to the current actor. No grant mutation. */
export function employeeBranches(tx:Tx,actor:AuthorizedIdentity,action:string,activeOnly=false){
 employeeAction(actor,action);
 const q=limitLocations(tx('locations_location as l').where('l.type','BRANCH').select('l.id','l.name','l.active'),tx,actor);
 if(activeOnly)q.where('l.active',true);return q;
}
export async function employeeBranch(tx:Tx,actor:AuthorizedIdentity,action:string,branchId:string,activeOnly=false){
 employeeAction(actor,action);
 const row=await scopedLocation(tx,actor,branchId);
 if(row.type!=='BRANCH'||(activeOnly&&!row.active))throw invalid('branchId','Select an active assigned branch.');
 return {id:row.id,name:row.name,active:row.active};
}
/** Query for eligible accounts, bound to an authorized branch, not arbitrary account lookup. */
export function employeeBranchUsers(tx:Tx,actor:AuthorizedIdentity,action:string,branchId:string){
 employeeAction(actor,action);
 return tx('locations_user_grant').where({location_id:branchId}).whereIn('location_id',employeeBranches(tx,actor,action,true).clearSelect().select('l.id')).select('user_id');
}
export async function employeeBindingBranch(tx:Tx,actor:AuthorizedIdentity,action:string,branchId:string,userId:string){
 employeeAction(actor,action);
 await employeeBranch(tx,actor,action,branchId,true);
 const row=await tx('locations_location').where({id:branchId,type:'BRANCH',active:true}).forShare().first('id','name');
 const grant=await tx('locations_user_grant').where({location_id:branchId,user_id:userId}).first('user_id');
 if(!row||!grant)throw invalid('branchId','Select a branch already assigned to this user.');
 return {id:row.id as string,name:row.name as string};
}
export function employeeCurrentGrants(tx:Tx,actor:AuthorizedIdentity,action:string){
 employeeAction(actor,action);
 return tx('locations_user_grant as g').whereIn('g.location_id',employeeBranches(tx,actor,action,true).clearSelect().select('l.id')).select('g.user_id','g.location_id');
}

/** Guard is exclusive; stable sorted branch locks precede any employee profile lock.
 * Location grants need no row lock (app intentionally has no UPDATE privilege); the same guard serializes grant changes.
 */
export async function lockEmployeeBranches(tx:Tx,actor:AuthorizedIdentity,action:string,branchIds:readonly string[]){
 const ids=[...new Set(branchIds)].sort();
 const rows=await employeeBranches(tx,actor,action).whereIn('l.id',ids).orderBy('l.id').forShare();
 if(rows.length!==ids.length)throw denied();
}
