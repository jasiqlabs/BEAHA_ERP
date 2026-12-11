export {resolveScope} from './location-policy.ts';
export type {ScopeMode} from './location-policy.ts';

import {limitLocations,scopedLocation} from './location-policy.ts';
import {denied,invalid,requireActions} from '../identity/public.ts';
import type {AuthorizedIdentity,Tx} from '../identity/public.ts';
function workplaceNameColumn(tx:Tx){return tx.raw("CASE WHEN l.type='WAREHOUSE' THEN l.name || ' (Warehouse)' ELSE l.name END AS name");}
function workplaceName(row:{name:string;type:string}){return row.type==='WAREHOUSE'?row.name+' (Warehouse)':row.name;}
function employeeAction(actor:AuthorizedIdentity,action:string){
 if(!['employees.view','employees.create','employees.edit','employees.change_status','employees.history','employees.lookup'].includes(action))throw denied();requireActions(actor,action);
}
/** Workforce workplace projection; retail operational lookup stays branch-only. */
export function employeeBranches(tx:Tx,actor:AuthorizedIdentity,action:string,activeOnly=false){
 employeeAction(actor,action);
 const q=limitLocations(tx('locations_location as l').select('l.id',workplaceNameColumn(tx),'l.active'),tx,actor);
 if(action==='employees.lookup')q.where('l.type','BRANCH');
 if(activeOnly)q.where('l.active',true);return q;
}
export async function employeeBranch(tx:Tx,actor:AuthorizedIdentity,action:string,branchId:string,activeOnly=false){
 employeeAction(actor,action);
 const row=await scopedLocation(tx,actor,branchId);
 if((action==='employees.lookup'&&row.type!=='BRANCH')||(activeOnly&&!row.active))throw invalid('branchId','Select an active assigned workplace.');
 return {id:row.id,name:workplaceName(row),active:row.active};
}
/** Query for eligible accounts, bound to an authorized branch, not arbitrary account lookup. */
export function employeeBranchUsers(tx:Tx,actor:AuthorizedIdentity,action:string,branchId:string){
 employeeAction(actor,action);
 return tx('locations_user_grant').where({location_id:branchId}).whereIn('location_id',employeeBranches(tx,actor,action,true).clearSelect().select('l.id')).select('user_id');
}
export async function employeeBindingBranch(tx:Tx,actor:AuthorizedIdentity,action:string,branchId:string,userId:string){
 employeeAction(actor,action);
 await employeeBranch(tx,actor,action,branchId,true);
 const row=await tx('locations_location').where({id:branchId,active:true}).forShare().first('id','name','type');
 const grant=await tx('locations_user_grant').where({location_id:branchId,user_id:userId}).first('user_id');
 if(!row||!grant)throw invalid('branchId','Select a workplace already assigned to this user.');
 return {id:row.id as string,name:workplaceName(row as {name:string;type:string})};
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

import {randomUUID} from 'node:crypto';
import {bumpPolicy,changeDigest,requireAdminKeys} from '../identity/public.ts';
import {grantReview,applyGrants} from './location-grants.ts';
import {ApiFault} from '../../platform/http-fault.ts';

/** Portal binding receives identity-validated target accounts under the same policy guard. */
export async function portalBranchReview(tx:Tx,actor:AuthorizedIdentity,users:readonly string[],initial=false){
 const manageable=limitLocations(tx('locations_location as l').where({'l.active':true}).select('l.id',workplaceNameColumn(tx)),tx,actor);
 if(initial){
  requireActions(actor,'identity.users.create','identity.users.assign_role','identity.users.view','locations.assign_scope');
  const rows=await manageable.orderBy('l.name').orderBy('l.id').limit(1001) as {id:string;name:string}[];
  if(rows.length>1000)throw new ApiFault(409,{code:'SCOPE_LIMIT',message:'Too many workplaces to review safely. Contact your administrator.'});
  return {initialBranches:rows,choices:new Map<string,{id:string;name:string}[]>(),revisions:new Map<string,string>()};
 }
 const choices=new Map<string,{id:string;name:string}[]>(),revisions=new Map<string,string>();
 if(!users.length)return {initialBranches:[],choices,revisions};
 const rows=await tx('locations_user_grant as g').join(manageable.as('b'),'b.id','g.location_id').whereIn('g.user_id',[...users]).select('g.user_id','b.id','b.name').orderBy('g.user_id').orderBy('b.name').orderBy('b.id').limit(10001) as {user_id:string;id:string;name:string}[];
 if(rows.length>10000)throw new ApiFault(409,{code:'SCOPE_LIMIT',message:'Too many workplace assignments to review safely. Contact your administrator.'});
 for(const row of rows){const items=choices.get(row.user_id)??[];if(items.length>=1000)throw new ApiFault(409,{code:'SCOPE_LIMIT',message:'Too many workplace assignments for an employee to review safely. Contact your administrator.'});items.push({id:row.id,name:row.name});choices.set(row.user_id,items);}
 const revs=await tx('locations_scope_revision').whereIn('user_id',[...users]).select('user_id','version') as {user_id:string;version:string}[];
 for(const row of revs)revisions.set(row.user_id,String(row.version));
 return {initialBranches:[],choices,revisions};
}
export async function portalAuthorizedBranch(tx:Tx,actor:AuthorizedIdentity,branchId:string){
 const row=await scopedLocation(tx,actor,branchId);return {id:row.id,name:workplaceName(row),active:row.active};
}
export async function lockPortalBranches(tx:Tx,actor:AuthorizedIdentity,ids:readonly string[]){
 const sorted=[...new Set(ids)].sort();if(!sorted.length)return;
 const rows=await limitLocations(tx('locations_location as l').whereIn('l.id',sorted).select('l.id'),tx,actor).orderBy('l.id').forShare();
 if(rows.length!==sorted.length)throw denied();
}
/** Used only with the session-derived account or an identity-validated receiving target. */
export async function currentPortalBranch(tx:Tx,userId:string,branchId:string){
 const row=await tx('locations_location as l').join('locations_user_grant as g','g.location_id','l.id').where({'l.id':branchId,'l.active':true,'g.user_id':userId}).select('l.id',workplaceNameColumn(tx)).first() as {id:string;name:string}|undefined;
 return row??null;
}
/** Explicit initial assignment for an account just inserted by identity, never an implicit grant. */
export async function assignInitialPortalBranch(tx:Tx,actor:AuthorizedIdentity,userId:string,branchId:string,requestKey:string,env:Readonly<Record<string,string|undefined>>){
 requireActions(actor,'identity.users.create','identity.users.assign_role','identity.users.view','locations.assign_scope');
 const review=await grantReview(tx,actor,userId,env);
 if(review.view.revision!=='0'||review.current.length||![...review.view.branches,...review.view.warehouses].some(x=>x.id===branchId&&x.active))throw invalid('employeePortalInitialBranchId','Choose an authorized active workplace before granting employee portal access.');
 await lockPortalBranches(tx,actor,[branchId]);
 const input={locationIds:[branchId],expectedRevision:'0',expectedManageableFingerprint:review.view.manageableFingerprint,requestKey};
 const changed=await applyGrants(tx,actor,userId,input,env),policy=await bumpPolicy(tx);
 const hash=changeDigest(requireAdminKeys(env).operation,'locations.assign_scope',userId,input);
 await tx('locations_audit').insert({id:randomUUID(),actor_id:actor.user.id,action_key:'locations.assign_scope',target_kind:'GRANTS',target_ref:userId,safe_changes:JSON.stringify(changed.changes),policy_version:policy,request_key:requestKey});
 await tx('locations_operation').insert({actor_id:actor.user.id,action_key:'locations.assign_scope',request_key:requestKey,payload_digest:hash,result_kind:'GRANTS',result_ref:userId,result_version:changed.revision,context_refs:[...new Set(changed.context)].sort()});
}

/** Set-based check for review and receipt, with no branch information returned to callers outside scope. */
export async function portalAuthorizedBranches(tx:Tx,actor:AuthorizedIdentity,ids:readonly string[]){
 const sorted=[...new Set(ids)].sort();if(!sorted.length)return new Map<string,{id:string;name:string}>();
 const rows=await limitLocations(tx('locations_location as l').whereIn('l.id',sorted).select('l.id',workplaceNameColumn(tx)),tx,actor) as {id:string;name:string}[];
 if(rows.length!==sorted.length)throw denied();return new Map(rows.map(r=>[r.id,r]));
}

/** BE-04 receiving contract: current scoped active workplaces (branch or warehouse).
 * Caller holds the shared identity policy guard. Exclusive branch row lock serializes
 * settings creation (including absent rows), roster changes and future mark validation.
 */
export type AttendanceSetupAction='attendance.settings.view'|'attendance.settings.manage'|'attendance.roster.view'|'attendance.roster.manage';
function attendanceSetupAction(actor:AuthorizedIdentity,action:AttendanceSetupAction){
 if(!['attendance.settings.view','attendance.settings.manage','attendance.roster.view','attendance.roster.manage'].includes(action))throw denied();
 requireActions(actor,action);
}
export function attendanceBranches(tx:Tx,actor:AuthorizedIdentity,action:AttendanceSetupAction){
 attendanceSetupAction(actor,action);
 return limitLocations(tx('locations_location as l').where({'l.active':true}).select('l.id',workplaceNameColumn(tx)),tx,actor);
}
export async function attendanceBranch(tx:Tx,actor:AuthorizedIdentity,action:AttendanceSetupAction,branchId:string,lock=false){
 const q=attendanceBranches(tx,actor,action).where('l.id',branchId);
 const row=await (lock?q.forUpdate():q).first() as {id:string;name:string}|undefined;
 if(!row)throw denied();
 return row;
}
export function attendanceBranchUsers(tx:Tx,actor:AuthorizedIdentity,action:'attendance.roster.view'|'attendance.roster.manage',branchId:string){
 return tx('locations_user_grant as g').where('g.location_id',branchId)
 .whereIn('g.location_id',attendanceBranches(tx,actor,action).clearSelect().select('l.id')).select('g.user_id');
}

/** Self attendance is only the current session's explicitly assigned active workplace. */
export async function attendanceOwnBranch(tx:Tx,actor:AuthorizedIdentity,branchId:string,lock=false){
 requireActions(actor,'employees.portal.access','attendance.own.mark');
 if(actor.role.protected)throw denied();
 const q=tx('locations_location as l').where({'l.id':branchId,'l.active':true})
  .whereIn('l.id',tx('locations_user_grant').where({user_id:actor.user.id}).select('location_id')).select('l.id',workplaceNameColumn(tx));
 const row=await (lock?q.forUpdate():q).first() as {id:string;name:string}|undefined;
 if(!row)throw denied();return row;
}

/** Historical attendance records use the actual recorded workplace, including inactive history. */
export function attendanceReportBranches(tx:Tx,actor:AuthorizedIdentity,action:'attendance.records.view'|'attendance.records.selfie_view'|'reports.attendance.view'|'reports.workforce.view'){
 if(!['attendance.records.view','attendance.records.selfie_view','reports.attendance.view','reports.workforce.view'].includes(action))throw denied();
 requireActions(actor,action,...(action==='attendance.records.selfie_view'?['attendance.records.view']:[]));
 return limitLocations(tx('locations_location as l').select('l.id',workplaceNameColumn(tx),'l.active'),tx,actor);
}
export async function attendanceReportBranch(tx:Tx,actor:AuthorizedIdentity,branchId:string,action:'attendance.records.view'|'attendance.records.selfie_view'){
 const row=await attendanceReportBranches(tx,actor,action).where('l.id',branchId).first() as {id:string;name:string;active:boolean}|undefined;
 if(!row)throw denied();return row;
}
/** Current eligible branch memberships only; caller supplies the permitted branch subquery. */
export function attendanceReportGrants(tx:Tx,actor:AuthorizedIdentity,allowedBranches:readonly string[]|undefined,action:'attendance.records.view'|'reports.attendance.view'|'reports.workforce.view'='attendance.records.view'){
 if(action!=='attendance.records.view'&&action!=='reports.attendance.view'&&action!=='reports.workforce.view')throw denied();
 const q=attendanceReportBranches(tx,actor,action).where('l.active',true);
 if(allowedBranches)q.whereIn('l.id',[...allowedBranches]);
 return tx('locations_user_grant as g').join(q.as('b'),'b.id','g.location_id').select('g.user_id','g.location_id');
}
/** Historical labels for actual session-owned mark/roster facts; never a client branch lookup. */
export async function ownAttendanceBranchLabels(tx:Tx,actor:AuthorizedIdentity,refs:readonly string[]){
 requireActions(actor,'employees.portal.access','attendance.own.history');
 if(actor.role.protected||refs.length>50)throw denied();
 const rows=refs.length?await tx('locations_location as l').whereIn('l.id',[...new Set(refs)]).select('l.id',workplaceNameColumn(tx)) as {id:string;name:string}[]:[];
 return new Map(rows.map(r=>[r.id,r.name]));
}

/** BE07 current retail branch or warehouse, under actual identity policy guard.
 * Lock current authorized location before source/operation and product/stock locks.
 */
export async function inventoryInwardLocation(tx:Tx,actor:AuthorizedIdentity,locationId:string,action:'inventory.inward'|'inventory.outward'|'inventory.serial.photo_edit'|'purchases.complete'='inventory.inward'){
 if(!['inventory.inward','inventory.outward','inventory.serial.photo_edit','purchases.complete'].includes(action))throw denied();requireActions(actor,action);
 const row=await limitLocations(tx('locations_location as l').where({'l.id':locationId,'l.active':true}).select('l.id','l.name','l.type'),tx,actor).forShare().first() as {id:string;name:string;type:'BRANCH'|'WAREHOUSE'}|undefined;
 if(!row)throw denied();return row;
}

/** BE07: queryable minimal location scope for stock and immutable movement projections.
 * Current permissions are evaluated inside the caller's identity transaction. */
export function inventoryReadLocations(tx:Tx,actor:AuthorizedIdentity,action:'inventory.stock.view'|'inventory.movement.view'|'inventory.serial.view'){
 if(!['inventory.stock.view','inventory.movement.view','inventory.serial.view'].includes(action))throw denied();
 requireActions(actor,action);
 const q=limitLocations(tx('locations_location as l').select('l.id','l.name','l.type'),tx,actor);
 if(action==='inventory.stock.view')q.where('l.active',true);
 return q;
}

/** Purchase owner uses this query only to scope its own document list. Historical
 * inactive locations remain visible to the currently authorized actor. */
export function purchaseReadLocations(tx:Tx,actor:AuthorizedIdentity){
 requireActions(actor,'purchases.view');
 return limitLocations(tx('locations_location as l').select('l.id','l.name','l.active'),tx,actor);
}

/** Current authorized purchase location lock before draft/product/stock work. */
export async function purchaseCompletionLocation(tx:Tx,actor:AuthorizedIdentity,locationId:string){
 requireActions(actor,'purchases.complete');
 await inventoryInwardLocation(tx,actor,locationId,'purchases.complete');
 return purchaseLegalLocation(tx,actor,'purchases.complete',locationId);
}
export async function purchaseDraftLegalLocation(tx:Tx,actor:AuthorizedIdentity,action:'purchases.create'|'purchases.edit',locationId:string){
 if(action!=='purchases.create'&&action!=='purchases.edit')throw denied();
 requireActions(actor,action,'purchases.cost_enter');
 return purchaseLegalLocation(tx,actor,action,locationId);
}
async function purchaseLegalLocation(tx:Tx,actor:AuthorizedIdentity,action:'purchases.create'|'purchases.edit'|'purchases.complete',locationId:string){
 const scope=await resolveScopeForPurchaseOwner(actor,action,locationId,'ACTIVE_WRITE',tx);
 const registration=scope.registration?await tx('locations_registration').where({id:scope.registration.id,active:true}).forShare().first('id','version','gstin','legal_name','registered_address','state_code'):undefined;
 return {...scope,registration:registration?{id:String(registration.id),version:String(registration.version),gstin:registration.gstin as string|null,legalName:String(registration.legal_name),registeredAddress:String(registration.registered_address),stateCode:String(registration.state_code)}:null};
}
import {resolveScope as resolveScopeForPurchaseOwner} from './location-policy.ts';

/** Payroll policy workplace scope: sensitive configuration, no role-name bypass. */
type PayrollPolicyAction='attendance.payroll_policy.view'|'attendance.payroll_policy.manage';
export function payrollPolicyBranches(tx:Tx,a:AuthorizedIdentity,action:PayrollPolicyAction){
 if(action!=='attendance.payroll_policy.view'&&action!=='attendance.payroll_policy.manage')throw denied();
 requireActions(a,'attendance.payroll_policy.view',action);
 return limitLocations(tx('locations_location as l').where({'l.active':true}).select('l.id',workplaceNameColumn(tx),'l.active'),tx,a);
}
export async function payrollPolicyBranch(tx:Tx,a:AuthorizedIdentity,action:PayrollPolicyAction,branchId:string,lock=false){
 const q=payrollPolicyBranches(tx,a,action).where('l.id',branchId);
 const row=await (lock?q.forUpdate():q).first() as {id:string;name:string;active:boolean}|undefined;
 if(!row)throw denied();return row;
}

/** Payroll review reads historical recorded workplace scope, no ungranted location. */
type PayrollReviewAction='attendance.payroll.view'|'attendance.payroll.review';
export function payrollReviewBranches(tx:Tx,a:AuthorizedIdentity,action:PayrollReviewAction){
 if(action!=='attendance.payroll.view'&&action!=='attendance.payroll.review')throw denied();
 requireActions(a,'attendance.payroll.view',action);
 return limitLocations(tx('locations_location as l').select('l.id',workplaceNameColumn(tx),'l.active'),tx,a);
}
export async function payrollReviewBranch(tx:Tx,a:AuthorizedIdentity,action:PayrollReviewAction,branchId:string,lock=false){
 const q=payrollReviewBranches(tx,a,action).where('l.id',branchId);
 const row=await (lock?q.forShare():q).first() as {id:string;name:string;active:boolean}|undefined;
 if(!row)throw denied();return row;
}
export async function payrollCompanyLabel(tx:Tx,a:AuthorizedIdentity,branchId:string){
 await payrollReviewBranch(tx,a,'attendance.payroll.review',branchId);
 const row=await tx('locations_location as l').join('locations_registration as r','r.id','l.registration_id').where({'l.id':branchId,'r.active':true}).select('r.id','r.legal_name','r.version').forShare().first() as {id:string;legal_name:string;version:string}|undefined;
 return row&&row.legal_name.trim()?{name:row.legal_name,registrationId:row.id,version:String(row.version)}:null;
}

/** Issue retains historical branch scope and serializes with attendance/policy changes. */
export async function payrollIssueBranch(tx:Tx,a:AuthorizedIdentity,branchId:string,lock=false){
 requireActions(a,'attendance.payroll.issue');
 const q=payrollReviewBranches(tx,a,'attendance.payroll.review').where('l.id',branchId);
 const row=await (lock?q.forUpdate():q).first() as {id:string;name:string;active:boolean}|undefined;
 if(!row)throw denied();return row;
}

/** BE09 owner-facing endpoint authorization. Caller holds current identity guard.
 * Both endpoint rows are locked in the same deterministic order before document/stock locks.
 * Only create/edit requires both grants; dispatch requires source, receipt destination.
 * Never returns unrelated location records or stock. */
export type TransferLegAction='stock_transfers.create'|'stock_transfers.edit'|'stock_transfers.dispatch'|'stock_transfers.receive';
export async function transferEndpoints(tx:Tx,a:AuthorizedIdentity,action:TransferLegAction,sourceId:string,destinationId:string){
 if(!['stock_transfers.create','stock_transfers.edit','stock_transfers.dispatch','stock_transfers.receive'].includes(action))throw denied();
 requireActions(a,action);
 if(sourceId===destinationId)throw invalid('destinationId','Choose a different destination.');
 const required=action==='stock_transfers.dispatch'?[sourceId]:action==='stock_transfers.receive'?[destinationId]:[sourceId,destinationId];
 const granted=await limitLocations(tx('locations_location as l').whereIn('l.id',required).where('l.active',true).select('l.id'),tx,a);
 if(granted.length!==required.length)throw denied();
 const rows=await tx('locations_location').whereIn('id',[sourceId,destinationId].sort()).orderBy('id').forShare().select('id','name','type','active') as {id:string;name:string;type:'BRANCH'|'WAREHOUSE';active:boolean}[];
 const source=rows.find(x=>x.id===sourceId),destination=rows.find(x=>x.id===destinationId);
 if(!source||!destination||!source.active||!destination.active)throw invalid('destinationId','Choose active transfer locations.');
 return {source,destination};
}

/** Transfer owner filters its documents by this current location scope before any projection. */
export function transferReadLocations(tx:Tx,a:AuthorizedIdentity,action:'stock_transfers.view'|'stock_transfers.create'|'stock_transfers.edit'){
 if(!['stock_transfers.view','stock_transfers.create','stock_transfers.edit'].includes(action))throw denied();
 requireActions(a,action);
 const q=limitLocations(tx('locations_location as l').select('l.id','l.name','l.type','l.active'),tx,a);
 if(action!=='stock_transfers.view')q.where('l.active',true);
 return q;
}
/** Minimal labels for only already-authorized transfer documents (bounded page x two). */
export async function transferEndpointLabels(tx:Tx,a:AuthorizedIdentity,ids:readonly string[]){
 requireActions(a,'stock_transfers.view');
 if(ids.length>100)throw denied();
 const rows=await tx('locations_location').whereIn('id',[...new Set(ids)]).select('id','name','active','type') as {id:string;name:string;active:boolean;type:'BRANCH'|'WAREHOUSE'}[];
 return new Map(rows.map(x=>[x.id,x]));
}

/** Coupon usage history includes only current assigned branch references, including inactive history.
 * Configuration permission does not imply branch access. */
export function couponUsageBranches(tx:Tx,actor:AuthorizedIdentity){
 requireActions(actor,'discounts.coupons.usage_view');
 return limitLocations(tx('locations_location as l').where('l.type','BRANCH').select('l.id','l.name'),tx,actor);
}

/** Wallet history branch projection. Inactive historical branches remain subject to current grants. */
export function walletHistoryBranches(tx:Tx,actor:AuthorizedIdentity){
 requireActions(actor,'wallet.history_view','customers.lookup');
 return limitLocations(tx('locations_location as l').where('l.type','BRANCH').select('l.id','l.name'),tx,actor);
}

/** BE12 owner-only branch projection. No registration or unrelated scope data. */
export function deliveryBranches(tx:Tx,a:AuthorizedIdentity,action:string,activeOnly=false){
 if(!['delivery.bookings.view','delivery.bookings.create','delivery.bookings.edit','delivery.bookings.dispatch','delivery.bookings.deliver','delivery.bookings.history','delivery.bookings.photo_view','delivery.bookings.photo_upload','delivery.dashboard.view','sales.pos.complete'].includes(action))throw denied();
 requireActions(a,action);
 const q=limitLocations(tx('locations_location as l').where('l.type','BRANCH').select('l.id','l.name','l.active'),tx,a);
 if(activeOnly)q.where('l.active',true);return q;
}
/** The caller holds the current identity policy guard. Lock active branch before owner rows. */
export async function deliveryBranch(tx:Tx,a:AuthorizedIdentity,action:string,branchId:string,write=false){
 const q=deliveryBranches(tx,a,action,write).where('l.id',branchId);
 const row=await (write?q.forShare():q).first() as {id:string;name:string;active:boolean}|undefined;
 if(!row)throw denied();return row;
}

/** Billing owner receives only current branch/active registration identity.
 * Shared registration series changes require every linked retail branch grant. */
export async function salesBillingScope(tx:Tx,a:AuthorizedIdentity,branchId:string,sharedWrite=false){
 requireActions(a,'sales.billing.manage');
 const scope=await resolveScopeForPurchaseOwner(a,'sales.billing.manage',branchId,'CURRENT_READ',tx);
 if(scope.type!=='BRANCH')throw denied();
 if(!scope.registration)return {id:scope.id,name:scope.name,registration:null};
 const reg=await tx('locations_registration').where({id:scope.registration.id,active:true}).forShare().first('id','legal_name','version');
 if(!reg)return {id:scope.id,name:scope.name,registration:null};
 if(sharedWrite&&!a.role.protected){
  const linked=await tx('locations_location').where({registration_id:reg.id,type:'BRANCH'}).orderBy('id').limit(1001).pluck('id') as string[];
  if(linked.length>1000)throw denied();
  const granted=await tx('locations_user_grant').where({user_id:a.user.id}).whereIn('location_id',linked).pluck('location_id');
  if(granted.length!==linked.length)throw denied();
 }
 return {id:scope.id,name:scope.name,registration:{key:String(reg.id),name:String(reg.legal_name),version:String(reg.version)}};
}

/** Historical sales document scope; no warehouse or implicit organization-wide
 * access. Only the actual current sales history/document permission may use it. */
export function saleReadBranches(tx:Tx,a:AuthorizedIdentity,action:'sales.history.view'|'sales.invoice.view'|'sales.invoice.print'|'sales.receipt.view'|'sales.receipt.print'){
 if(!['sales.history.view','sales.invoice.view','sales.invoice.print','sales.receipt.view','sales.receipt.print'].includes(action))throw denied();
 requireActions(a,action);
 return limitLocations(tx('locations_location as l').where('l.type','BRANCH').select('l.id','l.name'),tx,a);
}

/** BE13 current seller facts under the existing identity policy guard.
 * Read the branch and registration in canonical order before customer/product
 * locks. No cashier billing-configuration permission is inferred. */
export function saleCompletionLocation(tx:Tx,a:AuthorizedIdentity,branchId:string,historical=false){return saleLocationFacts(tx,a,branchId,'sales.pos.complete',historical);}
export function saleQuoteLocation(tx:Tx,a:AuthorizedIdentity,branchId:string){return saleLocationFacts(tx,a,branchId,'sales.pos.quote',false);}
export function estimatePricingLocation(tx:Tx,a:AuthorizedIdentity,branchId:string,action:'estimates.create'|'estimates.edit'){
 if(action!=='estimates.create'&&action!=='estimates.edit')throw denied();
 return saleLocationFacts(tx,a,branchId,action,false);
}
async function saleLocationFacts(tx:Tx,a:AuthorizedIdentity,branchId:string,action:'sales.pos.complete'|'sales.pos.quote'|'estimates.create'|'estimates.edit',historical:boolean){
 requireActions(a,action);
 const q=limitLocations(tx('locations_location as l').where({'l.id':branchId,'l.type':'BRANCH'}).select('l.id','l.name','l.registration_id','l.active'),tx,a);
 if(!historical)q.where('l.active',true);
 const branch=await q.forShare().first() as {id:string;name:string;registration_id:string|null;active:boolean}|undefined;
 if(!branch)throw denied();
 const r=branch.registration_id?await tx('locations_registration').where({id:branch.registration_id,active:true}).forShare().first('id','version','gstin','legal_name','registered_address','state_code'):undefined;
 return {id:branch.id,name:branch.name,active:branch.active,registration:r?{id:String(r.id),version:String(r.version),gstin:r.gstin as string|null,legalName:String(r.legal_name),registeredAddress:String(r.registered_address),stateCode:String(r.state_code)}:null};
}

/** BE15 scope for historical estimate-owned read and print. No warehouse or unrelated records. */
export function estimateReadBranches(tx:Tx,a:AuthorizedIdentity,action:'estimates.view'|'estimates.print'|'estimates.history'){
 if(!['estimates.view','estimates.print','estimates.history'].includes(action))throw denied();
 requireActions(a,action);
 return limitLocations(tx('locations_location as l').where('l.type','BRANCH').select('l.id','l.name','l.active'),tx,a);
}

/** BE16 completed return history is scoped to current authorized retail branches,
 * including inactive historical branches. No implicit warehouse or association scope. */
export function returnReadBranches(tx:Tx,a:AuthorizedIdentity){
 requireActions(a,'sales_returns.view','sales_returns.history');
 return limitLocations(tx('locations_location as l').where('l.type','BRANCH').select('l.id','l.name'),tx,a);
}

/** BE17 historical branch and warehouse scope. Association metadata never grants access. */
export function purchaseReturnReadLocations(tx:Tx,a:AuthorizedIdentity){
 requireActions(a,'purchase_returns.view','purchase_returns.history');
 return limitLocations(tx('locations_location as l').whereIn('l.type',['BRANCH','WAREHOUSE']).select('l.id','l.name','l.type'),tx,a);
}

/** BE18 directory: explicitly granted retail branches, including inactive historical records. */
export function leadReadBranches(tx:Tx,a:AuthorizedIdentity){
 requireActions(a,'leads.view');return limitLocations(tx('locations_location as l').where('l.type','BRANCH').select('l.id','l.name','l.active'),tx,a);
}

/** Explicit current target grants; caller holds shared policy guard. */
export async function leadAssignmentBranch(tx:Tx,a:AuthorizedIdentity,branchId:string){
 requireActions(a,'leads.view','leads.assign');
 const row=await leadReadBranches(tx,a).where({'l.id':branchId,'l.active':true}).forShare().first();
 if(!row)throw denied();
}
export function leadEligibleBranchUsers(tx:Tx,a:AuthorizedIdentity,branchId:string){
 requireActions(a,'leads.view');
 return tx('locations_user_grant as g').join(leadReadBranches(tx,a).where({'l.id':branchId,'l.active':true}).as('b'),'b.id','g.location_id').select('g.user_id');
}

/** BE19 scoped branch projection; caller holds current identity policy guard. */
export function complaintBranches(tx:Tx,a:AuthorizedIdentity,action:'complaints.view'|'complaints.create'|'complaints.lookup'|'complaints.edit'|'complaints.resolve'|'complaints.history'|'complaints.dashboard.view',activeOnly=false){
 if(!['complaints.view','complaints.create','complaints.lookup','complaints.edit','complaints.resolve','complaints.history','complaints.dashboard.view'].includes(action))throw denied();
 requireActions(a,'complaints.view',action);
 const q=limitLocations(tx('locations_location as l').where('l.type','BRANCH').select('l.id','l.name','l.active'),tx,a);
 if(activeOnly)q.where('l.active',true);
 return q;
}
export async function complaintBranch(tx:Tx,a:AuthorizedIdentity,action:Parameters<typeof complaintBranches>[2],branchId:string,write=false){
 const q=complaintBranches(tx,a,action,write).where('l.id',branchId);
 const r=await (write?q.forShare():q).first() as {id:string;name:string;active:boolean}|undefined;
 if(!r)throw denied();return r;
}

/** BE20: only the current journal branch scope; no warehouse or implicit association. */
export function journalBranches(tx:Tx,a:AuthorizedIdentity,action:'journals.view'|'journals.create'|'journals.edit'|'journals.accounts.lookup'|'journals.post',activeOnly=false){
 if(!['journals.view','journals.create','journals.edit','journals.accounts.lookup','journals.post'].includes(action))throw denied();
 requireActions(a,'journals.view',action);
 const q=limitLocations(tx('locations_location as l').where('l.type','BRANCH').select('l.id','l.name','l.active'),tx,a);
 if(activeOnly)q.where('l.active',true);return q;
}
export async function journalBranch(tx:Tx,a:AuthorizedIdentity,action:Parameters<typeof journalBranches>[2],branchId:string,write=false){
 const q=journalBranches(tx,a,action,write).where('l.id',branchId);
 const row=await (write?q.forShare():q).first() as {id:string;name:string;active:boolean}|undefined;
 if(!row)throw denied();return row;
}

import {contextOptions} from './location-grants.ts';

/** BE21 reporting: bounded historical scope, using the same explicit grants as report context.
 * The report owner supplies a finite approved action; no association or posting grant is inferred. */
export async function authorizedReportLocations(tx:Tx,a:AuthorizedIdentity,action:string){
 const allowed=['sales','customer_sales','purchase','supplier_purchase','sales_return','purchase_return','product_inventory','branch_stock','warehouse_stock','stock_transfer','payment_mode','finance_do','wallet','gst','non_gst','estimate','delivery','leads','complaints','attendance','workforce','issued_payroll'];
 if(!allowed.some(k=>action==='reports.'+k+'.view'))throw denied();
 requireActions(a,action,...(action==='reports.issued_payroll.view'?['attendance.payroll.view']:[]));
 const result=await contextOptions(tx,a,undefined,true);
 return {locations:[...result.branches,...result.warehouses],scopeRevision:result.scopeRevision};
}

/** Public bounded report scope; report owner must still require its own finite action. */
export async function reportLocationSelection(tx:Tx,a:AuthorizedIdentity,action:string,refs:readonly string[],branchOnly:boolean){
 const scope=await authorizedReportLocations(tx,a,action),allowed=new Map(scope.locations.filter(l=>!branchOnly||l.type==='BRANCH').map(l=>[l.id,l]));
 if(new Set(refs).size!==refs.length||refs.some(r=>!allowed.has(r)))throw denied();return allowed;
}

/** Scope from actual explicit grants, never association metadata. */
export async function workspaceStreamScope(tx:Tx,a:AuthorizedIdentity){
 if(a.role.protected)return {all:true,locations:new Set<string>(),activeLocations:new Set<string>(),activeBranches:new Set<string>()};
 const rows=await tx('locations_user_grant as g').join('locations_location as l','l.id','g.location_id').where('g.user_id',a.user.id).orderBy('l.id').limit(1001).select('l.id','l.type','l.active') as {id:string;type:string;active:boolean}[];
 const valid=rows.length<=1000?rows:[];
 return {all:false,locations:new Set(valid.map(r=>r.id)),activeLocations:new Set(valid.filter(r=>r.active).map(r=>r.id)),activeBranches:new Set(valid.filter(r=>r.active&&r.type==='BRANCH').map(r=>r.id))};
}

/** Protected administrator analytical filtering only. Explicit assignment intersection;
 * never grant or imply operational context, and never disclose ordinary-user assignments. */
export async function adminLocationUsers(tx:Tx,actor:AuthorizedIdentity,filters:{branchId?:string;warehouseId?:string}){
 requireActions(actor,'identity.users.view','locations.view');
 if(!actor.role.protected)throw denied();
 const {branchId,warehouseId}=filters;
 if(!branchId&&!warehouseId)throw invalid('request','Choose a branch or warehouse.');
 if(branchId&&(await scopedLocation(tx,actor,branchId)).type!=='BRANCH')throw invalid('branchId','Choose a branch.');
 if(warehouseId&&(await scopedLocation(tx,actor,warehouseId)).type!=='WAREHOUSE')throw invalid('warehouseId','Choose a warehouse.');
 const userIds=tx('locations_user_grant as g').where('g.location_id',branchId??warehouseId!).select('g.user_id');
 if(branchId&&warehouseId)userIds.whereIn('g.user_id',tx('locations_user_grant').where({location_id:warehouseId}).select('user_id'));
 return {userIds};
}

/** Bounded display-only assignment summary. Not a grant or an operational context. */
export async function adminUserLocationSummary(tx:Tx,actor:AuthorizedIdentity,userIds:readonly string[]){
 requireActions(actor,'identity.users.view','locations.view');if(!actor.role.protected||userIds.length>50)throw denied();
 const result=new Map<string,{branches:number;warehouses:number;firstBranch:string|null;firstWarehouse:string|null}>();
 if(!userIds.length)return result;
 const rows=await tx('locations_user_grant as g').join('locations_location as l','l.id','g.location_id').whereIn('g.user_id',userIds).select('g.user_id').select(tx.raw("count(*) FILTER (WHERE l.type='BRANCH') AS branches, count(*) FILTER (WHERE l.type='WAREHOUSE') AS warehouses, min(l.name) FILTER (WHERE l.type='BRANCH') AS first_branch, min(l.name) FILTER (WHERE l.type='WAREHOUSE') AS first_warehouse")).groupBy('g.user_id') as {user_id:string;branches:string;warehouses:string;first_branch:string|null;first_warehouse:string|null}[];
 for(const row of rows)result.set(row.user_id,{branches:Number(row.branches),warehouses:Number(row.warehouses),firstBranch:row.first_branch,firstWarehouse:row.first_warehouse});
 return result;
}
