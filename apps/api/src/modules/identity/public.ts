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

// Employee owner projections: only caller-authorized profile/branch user subqueries,
// never an unrestricted account directory or permission-management authority.
export {pageInput,searchText,queryActive,prefixPattern} from './identity-admin-policy.ts';
import {prefixPattern,mobilePrefix,invalid} from './identity-admin-policy.ts';
import type {Knex} from 'knex';
export function employeeIdentityProjection(tx:Tx,actor:AuthorizedIdentity,action:string,allowedUsers:Knex.QueryBuilder,search='',eligibleOnly=false){
 if(!['employees.view','employees.create','employees.edit','employees.lookup'].includes(action))throw denied();
 requireActions(actor,action);
 const q=tx('identity_users as u').join('identity_roles as r','r.id','u.role_id')
  .whereIn('u.id',allowedUsers).select('u.id as user_id','u.display_name as name','r.name as role_name','u.active as account_active','r.active as role_active','r.protected as protected_role')
  .select(tx.raw('lower(u.display_name) as name_key'))
  .select(tx.raw("concat('+91 ••••••',right(u.mobile_e164,4)) as mobile_display"))
  .select(tx.raw("EXISTS (SELECT 1 FROM identity_role_actions g JOIN identity_actions a ON a.action_key=g.action_key WHERE g.role_id=r.id AND a.delivered AND a.action_key='employees.portal.access') AS portal_granted"));
 if(eligibleOnly)q.where({'u.active':true,'r.active':true,'r.protected':false});
 if(search){const mobile=mobilePrefix(search);q.where(function(){this.whereRaw("lower(u.display_name) LIKE lower(?) ESCAPE '!'",[prefixPattern(search)]);if(mobile)this.orWhereRaw("u.mobile_e164 LIKE ? ESCAPE '!'",[prefixPattern(mobile)]);});}
 return q;
}
/** Call inside exclusive identity policy guard, before locking the location/profile. */
export async function lockEmployeeBindingAccount(tx:Tx,actor:AuthorizedIdentity,action:string,userId:string){
 if(!['employees.create','employees.edit','employees.change_status'].includes(action))throw denied();
 requireActions(actor,action);
 const hint=await tx('identity_users').where({id:userId}).first('role_id');
 const role=hint?await tx('identity_roles').where({id:hint.role_id}).forShare().first('active','protected'):undefined;
 const user=hint?await tx('identity_users').where({id:userId,role_id:hint.role_id}).forShare().first('active'):undefined;
 if(!role?.active||role.protected||!user?.active)throw invalid('userId','Select an eligible existing user account or contact your administrator.');
}

export {PORTAL} from './employee-portal-contract.ts';
export type {PortalBinding,PortalTarget,PortalReview,PortalReviewUser,PortalHook} from './employee-portal-contract.ts';

/** Minimal active-account projection for the employee owner's scoped attendance roster.
 * The supplied subquery is constructed by the employee owner from permitted active
 * branch profiles and explicit current grants. No mobile, role name or permission rows exposed.
 */
export function attendanceEligibleAccounts(tx:Tx,actor:AuthorizedIdentity,action:'attendance.roster.view'|'attendance.roster.manage',allowedUsers:Knex.QueryBuilder){
 if(action!=='attendance.roster.view'&&action!=='attendance.roster.manage')throw denied();
 requireActions(actor,action);
 return tx('identity_users as u').join('identity_roles as r','r.id','u.role_id')
 .whereIn('u.id',allowedUsers).where({'u.active':true,'r.active':true,'r.protected':false})
 .select('u.id as user_id','u.display_name as name');
}

/** Only the employee owner supplies user references from already-scoped attendance facts. */
export function attendanceReportAccounts(tx:Tx,actor:AuthorizedIdentity,allowedUsers:Knex.QueryBuilder,activeOnly=false,action:'attendance.records.view'|'reports.attendance.view'|'reports.workforce.view'='attendance.records.view'){
 if(action!=='attendance.records.view'&&action!=='reports.attendance.view'&&!(action==='reports.workforce.view'&&activeOnly))throw denied();requireActions(actor,action);
 const q=tx('identity_users as u').join('identity_roles as r','r.id','u.role_id')
  .whereIn('u.id',allowedUsers).select('u.id as user_id','u.display_name as name');
 if(activeOnly)q.where({'u.active':true,'r.active':true,'r.protected':false});
 return q;
}

/** Payroll names only, for employee-owner candidate subquery already scoped to recorded branch. */
export function payrollEmployeeAccounts(tx:Tx,a:AuthorizedIdentity,allowedUsers:Knex.QueryBuilder){
 requireActions(a,'attendance.payroll.view');
 return tx('identity_users as u').whereIn('u.id',allowedUsers).select('u.id as user_id','u.display_name as name',tx.raw('lower(u.display_name) AS name_key'));
}

/** Discount configuration: minimal role labels only, no grant or user information. */
export function discountRoleOptions(tx:Tx,a:AuthorizedIdentity,manage=false){
 requireActions(a,'discounts.rules.view',...(manage?['discounts.rules.manage']:[]));
 const q=tx('identity_roles as r').select('r.id','r.name','r.active');
 if(manage)q.where('r.active',true);
 return q;
}

/** Minimal current account eligibility for already scoped employee profiles. */
export function leadEligibleAccounts(tx:Tx,a:AuthorizedIdentity,allowedUsers:Knex.QueryBuilder){
 requireActions(a,'leads.view');
 return tx('identity_users as u').join('identity_roles as r','r.id','u.role_id').whereIn('u.id',allowedUsers)
 .where({'u.active':true,'r.active':true,'r.protected':false})
 .whereExists(function(){this.select('g.action_key').from('identity_role_actions as g').join('identity_actions as ia','ia.action_key','g.action_key').whereRaw('g.role_id=r.id').where({'g.action_key':'leads.view','ia.delivered':true});})
 .whereExists(function(){this.select('g.action_key').from('identity_role_actions as g').join('identity_actions as ia','ia.action_key','g.action_key').whereRaw('g.role_id=r.id').where('ia.delivered',true).whereIn('g.action_key',['leads.create','leads.edit','leads.followup','leads.status']);})
 .select('u.id as user_id','u.display_name as name');
}
