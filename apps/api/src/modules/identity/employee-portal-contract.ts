import type {AuthorizedIdentity} from './auth-service.ts';
import type {Tx} from './identity-admin-common.ts';
import {id,invalid,objectFields,version} from './identity-admin-policy.ts';

export const PORTAL='employees.portal.access';
export type PortalBinding={userId:string;branchId:string;expectedScopeRevision:string;expectedProfileVersion?:string};
export type PortalTarget={id:string;name:string};
export type PortalBranch={id:string;name:string};
export type PortalReviewUser={id:string;name:string;scopeRevision:string;profileVersion:string|null;profileState:'NEW'|'ACTIVE'|'INACTIVE';currentBranchId:string|null;branches:PortalBranch[]};
export type PortalReview={required:boolean;initialBranches:PortalBranch[];users:PortalReviewUser[]};
export type PortalHook={
 review(tx:Tx,actor:AuthorizedIdentity,targets:readonly PortalTarget[],initial:boolean):Promise<PortalReview>;
 bind(tx:Tx,actor:AuthorizedIdentity,targets:readonly PortalTarget[],bindings:readonly PortalBinding[],requestKey:string):Promise<void>;
 bindInitial(tx:Tx,actor:AuthorizedIdentity,target:PortalTarget,branchId:string,requestKey:string):Promise<void>;
 revoke(tx:Tx,actor:AuthorizedIdentity,targets:readonly PortalTarget[],requestKey:string):Promise<void>;
};
export function parsePortalBindings(value:unknown):PortalBinding[]{
 if(!Array.isArray(value)||value.length>1000)throw invalid('employeePortalBindings','Review the affected employees before granting access.');
 const result=value.map(v=>{const x=objectFields(v,['userId','branchId','expectedScopeRevision'],['expectedProfileVersion']);
  return {userId:id(x.userId,'userId'),branchId:id(x.branchId,'branchId'),expectedScopeRevision:x.expectedScopeRevision==='0'?'0':version(x.expectedScopeRevision,'expectedScopeRevision'),...(Object.hasOwn(x,'expectedProfileVersion')?{expectedProfileVersion:version(x.expectedProfileVersion,'expectedProfileVersion')}:{})};
 });
 if(new Set(result.map(x=>x.userId)).size!==result.length)throw invalid('employeePortalBindings','Select one branch for each affected employee.');
 return result.sort((a,b)=>a.userId.localeCompare(b.userId));
}
export function portalFields(x:Record<string,unknown>,initial=false){
 if(initial)return Object.hasOwn(x,'employeePortalInitialBranchId')?{employeePortalInitialBranchId:id(x.employeePortalInitialBranchId,'employeePortalInitialBranchId')}:{};
 return Object.hasOwn(x,'employeePortalBindings')?{employeePortalBindings:parsePortalBindings(x.employeePortalBindings)}:{};
}
