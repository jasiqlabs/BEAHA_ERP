import type {AuthorizedIdentity} from './auth-service.ts';
import type {Tx} from './identity-admin-common.ts';

export const PORTAL='employees.portal.access';
export type PortalBinding={userId:string;branchId:string;expectedScopeRevision:string;expectedProfileVersion?:string};
export type PortalTarget={id:string;name:string};
export type PortalBranch={id:string;name:string};
export type PortalReviewUser={id:string;name:string;scopeRevision:string;profileVersion:string|null;profileState:'NEW'|'ACTIVE'|'INACTIVE';currentBranchId:string|null;branches:PortalBranch[]};
export type PortalReview={required:boolean;initialBranches:PortalBranch[];users:PortalReviewUser[]};
export type PortalHook={
 review(tx:Tx,actor:AuthorizedIdentity,targets:readonly PortalTarget[],initial:boolean):Promise<PortalReview>;
 bind(tx:Tx,actor:AuthorizedIdentity,targets:readonly PortalTarget[],bindings:readonly PortalBinding[],requestKey:string,identityAction:string):Promise<void>;
 bindInitial(tx:Tx,actor:AuthorizedIdentity,target:PortalTarget,branchId:string,requestKey:string,identityAction:string):Promise<void>;
 revoke(tx:Tx,actor:AuthorizedIdentity,targets:readonly PortalTarget[],requestKey:string):Promise<void>;
 authorizeReceipt(tx:Tx,actor:AuthorizedIdentity,requestKey:string,identityAction:string):Promise<void>;
};
