/** Public identity transaction and authorization surface for delivered owner modules. */
export {IdentityAuthService} from './auth-service.ts';
export type {AuthorizedIdentity} from './auth-service.ts';
export type {Tx} from './identity-admin-common.ts';
export {requireAdminKeys,bumpPolicy,changeDigest} from './identity-admin-common.ts';
export {id,requireActions,absent,denied,stale,invalid,nextVersion,cursorBinding,encodeCursor,decodeCursor,assertSamePayload} from './identity-admin-policy.ts';
export {browserCookie} from './session-policy.ts';
export {requireOrigin} from './otp-policy.ts';
import {visibleUser,roleGrants} from './identity-admin-common.ts';
import {requireActions,assertCeiling,denied,inactiveRole} from './identity-admin-policy.ts';
import type {Tx} from './identity-admin-common.ts';
import type {AuthorizedIdentity} from './auth-service.ts';
/** Identity owner validates the target account; no private row or role is exported. */
export async function scopeTarget(tx:Tx,actor:AuthorizedIdentity,target:string){
 requireActions(actor,'identity.users.view','locations.assign_scope');
 const {user,role}=await visibleUser(tx,actor,target);
 if(role.protected||user.id===actor.user.id)throw denied();
 if(!user.active||!role.active)throw inactiveRole();
 const grants=await roleGrants(tx,role);assertCeiling(actor,grants.map(g=>g.action_key),grants.filter(g=>g.sensitive).map(g=>g.action_key));
 return {id:user.id,name:user.display_name};
}

/** Business display label only; no private identity or contact information. */
export async function actorLabels(tx:Tx,ids:readonly string[]):Promise<Map<string,string>>{
 if(!ids.length)return new Map();
 const rows=await tx('identity_users').whereIn('id',[...new Set(ids)]).select('id','display_name') as Array<{id:string;display_name:string}>;
 return new Map(rows.map(r=>[r.id,r.display_name]));
}
