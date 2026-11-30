import {randomUUID} from 'node:crypto';
import {ApiFault} from '../../platform/http-fault.ts';
import {denied,invalid,stale,nextVersion,PORTAL} from '../identity/public.ts';
import type {AuthorizedIdentity,Tx,PortalHook,PortalBinding,PortalTarget,PortalReview,PortalReviewUser} from '../identity/public.ts';
import {portalBranchReview,portalAuthorizedBranches,lockPortalBranches,currentPortalBranch,assignInitialPortalBranch} from '../locations/public.ts';
import {planPortalBindings,portalBranchChoices} from './portal-plan.ts';
type Profile={id:string;user_id:string;branch_id:string;active:boolean;version:string};
const noBranch=()=>invalid('employeePortalBindings','Choose an assigned active workplace for every affected employee before granting portal access.');
const inactive=()=>new ApiFault(409,{code:'PROFILE_INACTIVE',message:'An employee profile is inactive. An authorized administrator must activate it before granting access.'});
async function audit(tx:Tx,a:AuthorizedIdentity,p:Profile,event:string,key:string,changes:Record<string,unknown>){
 await tx('employees_audit').insert({id:randomUUID(),actor_id:a.user.id,employee_id:p.id,branch_id:p.branch_id,event_key:event,request_key:key,redacted_changes:JSON.stringify(changes)});
}
export async function employeePortalSelf(tx:Tx,userId:string){
 const profile=await tx<Profile>('employees_profile').where({user_id:userId,active:true}).first();
 if(!profile)return null;
 const branch=await currentPortalBranch(tx,userId,profile.branch_id);
 return branch?{profileId:profile.id,branchName:branch.name}:null;
}
export class EmployeePortalHook implements PortalHook{
 private readonly env:Readonly<Record<string,string|undefined>>;
 constructor(env:Readonly<Record<string,string|undefined>>){this.env=env;}
 async review(tx:Tx,a:AuthorizedIdentity,targets:readonly PortalTarget[],initial:boolean):Promise<PortalReview>{
  if(targets.length>1000)throw new ApiFault(409,{code:'SCOPE_LIMIT',message:'Too many affected employees to review safely. Contact your administrator.'});
  const ids=targets.map(x=>x.id);
  const scopes=await portalBranchReview(tx,a,ids,initial);
  if(initial)return {required:true,initialBranches:scopes.initialBranches,users:[]};
  const profiles=ids.length?await tx<Profile>('employees_profile').whereIn('user_id',ids).select('id','user_id','branch_id','active','version'):[];
  await portalAuthorizedBranches(tx,a,profiles.map(p=>p.branch_id));
  const byUser=new Map(profiles.map(p=>[p.user_id,p]));
  const users:PortalReviewUser[]=[];
  for(const target of targets){
   const p=byUser.get(target.id),branches=scopes.choices.get(target.id)??[];
   // A delegated actor must not learn names or branch details outside their authority.
   if(!a.role.protected&&!branches.length)throw denied();
   users.push({id:target.id,name:target.name,scopeRevision:scopes.revisions.get(target.id)??'0',profileVersion:p?String(p.version):null,profileState:p?p.active?'ACTIVE':'INACTIVE':'NEW',currentBranchId:p?.branch_id??null,branches:portalBranchChoices(branches,p?.branch_id??null,a.actions.includes('employees.edit'))});
  }
  return {required:true,initialBranches:[],users};
 }
 async bind(tx:Tx,a:AuthorizedIdentity,targets:readonly PortalTarget[],bindings:readonly PortalBinding[],key:string,identityAction:string){
  const review=await this.review(tx,a,targets,false),plan=planPortalBindings(review.users,bindings,a.actions.includes('employees.edit'));
  if(!plan.ok){if(plan.reason==='STALE')throw stale();if(plan.reason==='INACTIVE')throw inactive();if(plan.reason==='DENIED')throw denied();throw noBranch();}
  const branchRefs=plan.items.flatMap(x=>[x.binding.branchId,...(x.user.currentBranchId?[x.user.currentBranchId]:[])]);
  await lockPortalBranches(tx,a,branchRefs);
  const branchLabels=await portalAuthorizedBranches(tx,a,branchRefs);
  // Identity owns the exclusive guard and sorted account locks. Branch locks precede profile locks.
  const locked=targets.length?await tx<Profile>('employees_profile').whereIn('user_id',targets.map(x=>x.id)).orderBy('user_id').forUpdate():[];
  const byUser=new Map(locked.map(p=>[p.user_id,p]));
  for(const {user,binding,reassign} of plan.items){
   const current=byUser.get(user.id),branch=user.branches.find(b=>b.id===binding.branchId)!;
   if((current?String(current.version):null)!==user.profileVersion||current?.branch_id!==(user.currentBranchId??undefined))throw stale();
   if(current&&!current.active)throw inactive();
   let profile:Profile;
   if(!current){
    profile={id:randomUUID(),user_id:user.id,branch_id:binding.branchId,active:true,version:'1'};
    try{await tx('employees_profile').insert({id:profile.id,user_id:profile.user_id,branch_id:profile.branch_id,created_by:a.user.id});}
    catch(e){if(e&&typeof e==='object'&&'code'in e&&['23503','23505','23514'].includes(String(e.code)))throw new ApiFault(409,{code:'PROFILE_BINDING_FAILED',message:'Could not save employee access. No grant was saved. Review the employee and workplace assignment.'});throw e;}
    await audit(tx,a,profile,'employees.create',key,{event:'created',branch:branch.name});
   }else if(reassign){
    const old=branchLabels.get(current.branch_id)!,version=nextVersion(String(current.version));
    if(!await tx('employees_profile').where({id:current.id,version:current.version}).update({branch_id:binding.branchId,version,updated_at:tx.fn.now()}))throw stale();
    profile={...current,branch_id:binding.branchId,version};
    await audit(tx,a,profile,'employees.edit',key,{event:'reassigned',branch:{before:old.name,after:branch.name}});
   }else profile=current;
   await audit(tx,a,profile,PORTAL,key,{event:'portal_granted',branch:branch.name,identityAction,...(reassign&&current?{originalBranchRef:current.branch_id}:{})});
  }
 }
 async bindInitial(tx:Tx,a:AuthorizedIdentity,target:PortalTarget,branchId:string,key:string,identityAction:string){
  await assignInitialPortalBranch(tx,a,target.id,branchId,key,this.env);
  await this.bind(tx,a,[target],[{userId:target.id,branchId,expectedScopeRevision:'1'}],key,identityAction);
 }
 async authorizeReceipt(tx:Tx,a:AuthorizedIdentity,key:string,identityAction:string){
  const rows=await tx('employees_audit as e').join('employees_profile as p','p.id','e.employee_id').where({'e.actor_id':a.user.id,'e.request_key':key,'e.event_key':PORTAL}).whereRaw("e.redacted_changes->>'identityAction' = ?",[identityAction]).select('e.branch_id','p.branch_id as current_branch',tx.raw("e.redacted_changes->>'originalBranchRef' AS original_branch")) as {branch_id:string;current_branch:string;original_branch:string|null}[];
  await portalAuthorizedBranches(tx,a,rows.flatMap(r=>[r.branch_id,r.current_branch,...(r.original_branch?[r.original_branch]:[])]));
 }
 async revoke(tx:Tx,a:AuthorizedIdentity,targets:readonly PortalTarget[],key:string){
  if(!targets.length)return;
  // The identity owner has authorized the access change; this only records history, never exposes a profile.
  const rows=await tx<Profile>('employees_profile').whereIn('user_id',targets.map(t=>t.id)).orderBy('user_id').select('id','user_id','branch_id','active','version');
  for(const p of rows)await audit(tx,a,p,'employees.portal.revoked',key,{event:'portal_revoked'});
 }
}
