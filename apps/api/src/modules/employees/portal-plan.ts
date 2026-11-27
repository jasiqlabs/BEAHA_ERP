import type {PortalBinding,PortalReviewUser} from '../identity/public.ts';
export type PortalPlanResult={ok:true;items:{user:PortalReviewUser;binding:PortalBinding;reassign:boolean}[]}|{ok:false;reason:'MISSING_BRANCH'|'INACTIVE'|'STALE'|'DENIED'};
/** A portal grant can reuse the current assignment without employee.edit, but may not offer reassignment. */
export function portalBranchChoices<T extends {id:string}>(branches:readonly T[],currentBranchId:string|null,canReassign:boolean):T[]{
 return currentBranchId!==null&&!canReassign?branches.filter(b=>b.id===currentBranchId):[...branches];
}
/** All rows must be valid before any write; never partially grant a role. */
export function planPortalBindings(users:readonly PortalReviewUser[],bindings:readonly PortalBinding[],canReassign:boolean):PortalPlanResult{
 if(users.length!==bindings.length||new Set(bindings.map(b=>b.userId)).size!==bindings.length)return {ok:false,reason:'MISSING_BRANCH'};
 const byUser=new Map(bindings.map(b=>[b.userId,b])),items=[];
 for(const user of users){
  const binding=byUser.get(user.id);
  if(!binding||!user.branches.some(b=>b.id===binding.branchId))return {ok:false,reason:'MISSING_BRANCH'};
  if(user.scopeRevision!==binding.expectedScopeRevision||(user.profileVersion??undefined)!==binding.expectedProfileVersion)return {ok:false,reason:'STALE'};
  if(user.profileState==='INACTIVE')return {ok:false,reason:'INACTIVE'};
  const reassign=user.currentBranchId!==null&&user.currentBranchId!==binding.branchId;
  if(reassign&&!canReassign)return {ok:false,reason:'DENIED'};
  items.push({user,binding,reassign});
 }
 return {ok:true,items:items.sort((a,b)=>a.user.id.localeCompare(b.user.id))};
}
