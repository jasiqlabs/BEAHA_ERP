import {randomUUID} from 'node:crypto';
import {ApiFault} from '../../platform/http-fault.ts';
import {directorySummary,parseSummaryFlag,parseDirectorySort,directoryDate} from '../../platform/directory-summary.ts';
import type {Knex} from 'knex';
import {IdentityAuthService} from './auth-service.ts';
import type {AuthorizedIdentity} from './auth-service.ts';
import {A,absent,assertCeiling,bool,createInput,cursorBinding,decodeCursor,denied,editInput,encodeCursor,id,inactiveRole,invalid,maskMobile,mobilePrefix,nextVersion,objectFields,pageInput,prefixPattern,protectedAccount,queryActive,requireActions,searchText,stale,userStatusInput,assertUserStatus,roleCreateInput,roleEditInput,assertRoleMutable,assertAssignmentRevision,exceeds,roleStatusInput,assertRoleStatus} from './identity-admin-policy.ts';
import {audit,bumpPolicy,changeDigest,completeOperation,eligibleRole,historyRows,limitRoleQuery,mapWriteError,operationLookup,operationStatus,requireAdminKeys,roleGrants,visibleUser,visibleRole,allActions,assertVisibleScopeTarget} from './identity-admin-common.ts';
import type {AdminRole,AdminUser,Tx} from './identity-admin-common.ts';
import {PORTAL} from './employee-portal-contract.ts';
import type {PortalHook,PortalTarget,PortalBinding,PortalReview} from './employee-portal-contract.ts';

export type IdentityRequest={token:unknown;csrf?:unknown};
/** Injected location-owner projection; no identity dependency on location storage. */
export type AdminLocationSummary=(tx:Tx,actor:AuthorizedIdentity,userIds:readonly string[])=>Promise<Map<string,{branches:number;warehouses:number;firstBranch:string|null;firstWarehouse:string|null}>>;
export type AdminLocationUsers=(tx:Tx,actor:AuthorizedIdentity,filters:{branchId?:string;warehouseId?:string})=>Promise<{userIds:Knex.QueryBuilder}>;
function summary(u:AdminUser,r:AdminRole,full=false){return {id:u.id,name:u.display_name,mobileDisplay:full?u.mobile_e164:maskMobile(u.mobile_e164),role:{id:r.id,name:r.name},active:u.active,version:String(u.version),protected:r.protected};}
function userAllowedActions(u:Pick<AdminUser,'id'>,r:Pick<AdminRole,'protected'>,actor:AuthorizedIdentity){
  const allow:string[]=[A.userView,A.userHistory,A.userEdit,A.userAssign,A.userStatus].filter(k=>actor.actions.includes(k)&&(!r.protected||k===A.userView||k===A.userHistory||(actor.role.protected&&actor.user.id===u.id&&k===A.userEdit)));
  if(!actor.role.protected&&actor.user.id===u.id){const i=allow.indexOf(A.userAssign);if(i>=0)allow.splice(i,1);}
  return allow;
}
function detail(u:AdminUser,r:AdminRole,actor:AuthorizedIdentity){
  return {...summary(u,r,true),roleActive:r.active,allowedActions:userAllowedActions(u,r,actor),createdAt:new Date(u.created_at).toISOString(),updatedAt:new Date(u.updated_at).toISOString()};
}

function roleSummary(r:AdminRole,permissionCount:number,assignedCount:number){return {id:r.id,name:r.name,description:r.description,active:r.active,protected:r.protected,permissionCount,assignedCount,version:String(r.version),assignmentRevision:String(r.assignment_revision)};}
async function countAssigned(tx:Tx,roleId:string){const row=await tx('identity_users').where({role_id:roleId}).count('* as n').first();return Number(row?.n??0);}
function roleAllowedActions(r:AdminRole,actor:AuthorizedIdentity){
  const mutable=!r.protected&&r.id!==actor.role.id;
  const allowed:string[]=[A.roleView,A.roleHistory,A.roleUsers].filter(k=>actor.actions.includes(k));
  if(mutable&&actor.actions.includes(A.roleEdit))allowed.push(A.roleEdit);
  if(mutable&&actor.actions.includes(A.roleGrants))allowed.push(A.roleGrants);
  if(mutable&&actor.actions.includes(A.roleStatus)&&actor.actions.includes(A.roleGrants))allowed.push(A.roleStatus);
  return allowed;
}
function assignableAction(actor:AuthorizedIdentity,a:{action_key:string;sensitive:boolean}){return !['delivery.types.manage','finance.providers.manage'].includes(a.action_key)&&actor.actions.includes(A.roleGrants)&&(actor.role.protected||(actor.actions.includes(a.action_key)&&!a.sensitive));}
async function roleDetail(tx:Tx,r:AdminRole,actor:AuthorizedIdentity){
  const grants=await roleGrants(tx,r);
  return {...roleSummary(r,grants.length,await countAssigned(tx,r.id)),actionKeys:grants.map(g=>g.action_key),allowedActions:roleAllowedActions(r,actor),template:r.protected?'Protected template':r.template_key?'Default template':'Custom role'};
}
async function validateGrants(tx:Tx,actor:AuthorizedIdentity,keys:readonly string[]){
  const catalog=await allActions(tx),selected=catalog.filter(a=>keys.includes(a.action_key));
  if(selected.length!==keys.length||keys.some(k=>k==='delivery.types.manage'||k==='finance.providers.manage'))throw invalid('actionKeys','Select only assignable delivered permissions.');
  assertCeiling(actor,selected.map(a=>a.action_key),selected.filter(a=>a.sensitive).map(a=>a.action_key));
  return selected;
}
async function replaceGrants(tx:Tx,roleId:string,keys:readonly string[],actorId:string){
  // Replace delivered grants only; never broaden or delete not-yet-delivered receiving-owner policy.
  await tx('identity_role_actions').where({role_id:roleId}).whereIn('action_key',tx('identity_actions').where({delivered:true}).select('action_key')).del();
  if(keys.length)await tx('identity_role_actions').insert(keys.map(action_key=>({role_id:roleId,action_key,granted_by:actorId})));
}

const noPortalReview=():PortalReview=>({required:false,initialBranches:[],users:[]});
const hasPortal=async(tx:Tx,role:AdminRole)=>!role.protected&&(await roleGrants(tx,role)).some(g=>g.action_key===PORTAL);
const targetFor=(u:AdminUser):PortalTarget=>({id:u.id,name:u.display_name});
function noBindings(value:unknown){if(value!==undefined)throw invalid('employeePortalBindings','Review the current role and employee access before saving.');}
async function lockPortalAccounts(tx:Tx,roleIds:readonly string[],userIds:readonly string[]){
 if(roleIds.length)await tx('identity_roles').whereIn('id',[...new Set(roleIds)].sort()).select('id').orderBy('id').forShare();
 if(userIds.length)await tx('identity_users').whereIn('id',[...new Set(userIds)].sort()).select('id').orderBy('id').forShare();
}
async function activeTargets(tx:Tx,roleId:string,lock=false):Promise<PortalTarget[]>{
 if(lock)await lockPortalAccounts(tx,[roleId],[]);
 const q=tx<AdminUser>('identity_users').where({role_id:roleId,active:true}).select('id','display_name').orderBy('id').limit(1001);
 const rows=await (lock?q.forShare():q);
 if(rows.length>1000)throw new ApiFault(409,{code:'SCOPE_LIMIT',message:'Too many affected accounts to review safely. Contact your administrator.'});
 return rows.map(u=>({id:u.id,name:u.display_name}));
}
export class IdentityAdminService{
  private readonly auth:IdentityAuthService;
  private readonly env:Readonly<Record<string,string|undefined>>;
  private readonly portal:PortalHook|undefined;
  private readonly locationUsers:AdminLocationUsers|undefined;
  private readonly locationSummary:AdminLocationSummary|undefined;
  constructor(auth:IdentityAuthService,env:Readonly<Record<string,string|undefined>>,portal?:PortalHook,locationUsers?:AdminLocationUsers,locationSummary?:AdminLocationSummary){
    this.auth=auth;this.env=env;this.portal=portal;this.locationUsers=locationUsers;this.locationSummary=locationSummary;
  }
  private receivingPortal():PortalHook{if(!this.portal)throw new ApiFault(503,{code:'PORTAL_UNAVAILABLE',message:'Employee portal setup is temporarily unavailable. Contact your administrator.'});return this.portal;}
  private async bindPortal(tx:Tx,actor:AuthorizedIdentity,targets:PortalTarget[],bindings:PortalBinding[]|undefined,key:string,action:string){
    await this.receivingPortal().bind(tx,actor,targets,bindings??[],key,action);
  }
  async portalReview(req:IdentityRequest,input:unknown){
    const q=objectFields(input,['mode'],['userId','roleId']),mode=q.mode;
    if(typeof mode!=='string'||!['user-create','user-role','user-activate','role-grant','role-activate'].includes(mode))throw invalid('mode','Review the employee access change.');
    const wantsUser=mode==='user-role'||mode==='user-activate',wantsRole=mode!=='user-activate';
    if(wantsUser!==Object.hasOwn(q,'userId')||wantsRole!==Object.hasOwn(q,'roleId'))throw invalid('request','Review the selected user or role.');
    const userId=wantsUser?id(q.userId,'userId'):undefined,roleId=wantsRole?id(q.roleId,'roleId'):undefined;
    const actions=mode==='user-create'?[A.userCreate,A.userAssign]:mode==='user-role'?[A.userView,A.userEdit,A.userAssign]:mode==='user-activate'?[A.userView,A.userStatus]:mode==='role-grant'?[A.roleView,A.roleEdit,A.roleGrants]:[A.roleView,A.roleStatus,A.roleGrants];
    return this.auth.authorize(req.token,{actions,interactive:true},async(tx,actor)=>{
      const hook=this.receivingPortal();
      if(mode==='user-create'){const role=await eligibleRole(tx,actor,roleId!);return await hasPortal(tx,role)?hook.review(tx,actor,[],true):noPortalReview();}
      if(mode==='user-role'||mode==='user-activate'){
        const {user,role}=await visibleUser(tx,actor,userId!);if(role.protected)throw protectedAccount();
        if(mode==='user-role'){
          if(actor.user.id===user.id)throw denied();
          const next=await eligibleRole(tx,actor,roleId!);
          if(!user.active||next.id===role.id||!await hasPortal(tx,next))return noPortalReview();
          return hook.review(tx,actor,[targetFor(user)],false);
        }
        if(user.active||!role.active||!await hasPortal(tx,role))return noPortalReview();
        await eligibleRole(tx,actor,role.id);return hook.review(tx,actor,[targetFor(user)],false);
      }
      const role=await visibleRole(tx,actor,roleId!);assertRoleMutable(actor.role.id,role);
      if(mode==='role-grant'){
        await validateGrants(tx,actor,[PORTAL]);if(!role.active||await hasPortal(tx,role))return noPortalReview();
      }else{
        if(role.active||!await hasPortal(tx,role))return noPortalReview();
        const grants=await roleGrants(tx,role);assertCeiling(actor,grants.map(g=>g.action_key),grants.filter(g=>g.sensitive).map(g=>g.action_key));
      }
      return hook.review(tx,actor,await activeTargets(tx,role.id),false);
    });
  }
  async users(req:IdentityRequest,input:unknown){
    const {q,limit,cursor}=pageInput(input,['search','roleId','active','includeSummary','branchId','warehouseId','sort','protected','createdFrom','createdTo']),search=searchText(q.search),roleId=q.roleId===undefined?undefined:id(q.roleId,'roleId'),active=queryActive(q.active),protectedOnly=queryActive(q.protected),includeSummary=parseSummaryFlag(q.includeSummary),sort=parseDirectorySort(q.sort),branchId=q.branchId===undefined?undefined:id(q.branchId,'branchId'),warehouseId=q.warehouseId===undefined?undefined:id(q.warehouseId,'warehouseId'),keys=requireAdminKeys(this.env);
    const createdFrom=directoryDate(q.createdFrom,'createdFrom'),createdTo=directoryDate(q.createdTo,'createdTo');
    if(createdFrom&&createdTo&&createdFrom>createdTo)throw invalid('createdTo','End date must be on or after the start date.');
    return this.auth.authorize(req.token,{actions:[A.userView],interactive:true},async(tx,actor)=>{
      const binding=cursorBinding(keys.cursor,actor,'users',{search,roleId,active,limit,...(createdFrom?{createdFrom}:{}),...(createdTo?{createdTo}:{}),...(protectedOnly!==undefined?{protected:protectedOnly}:{}),...(branchId?{branchId}:{}),...(warehouseId?{warehouseId}:{}),...(sort==='desc'?{sort}:{})}),anchor=decodeCursor(keys.cursor,binding,cursor);
      const query=limitRoleQuery(tx('identity_users as u').join('identity_roles as r','r.id','u.role_id').select('u.*','r.name as role_name','r.protected as role_protected','r.active as role_active'),actor,'r');
      if(branchId||warehouseId){
        if(!actor.role.protected||!actor.actions.includes('locations.view'))throw denied();
        if(!this.locationUsers)throw new ApiFault(503,{code:'LOCATION_FILTER_UNAVAILABLE',message:'Location filtering is temporarily unavailable. Clear the location filter and try again.'});
        const {userIds}=await this.locationUsers(tx,actor,{...(branchId?{branchId}:{}),...(warehouseId?{warehouseId}:{})});
        query.whereIn('u.id',userIds);
      }
      if(protectedOnly!==undefined)query.where('r.protected',protectedOnly);if(roleId)query.where('u.role_id',roleId);if(active!==undefined)query.where('u.active',active);
      if(search){const mobile=mobilePrefix(search);query.where(function(){this.whereRaw("lower(u.display_name) LIKE lower(?) ESCAPE '!'",[prefixPattern(search)]);if(mobile)this.orWhere('u.mobile_e164','like',mobile+'%');});}
      if(createdFrom)query.whereRaw('u.created_at >= ?::timestamptz',[createdFrom+'T00:00:00+05:30']);
      if(createdTo)query.whereRaw("u.created_at < ?::timestamptz + interval '24 hours'",[createdTo+'T00:00:00+05:30']);
      const totals=includeSummary?await directorySummary(tx,query,'u'):undefined;
      if(anchor)query.whereRaw(sort==='desc'?'(u.display_name,u.id) < (?,?::uuid)':'(u.display_name,u.id) > (?,?::uuid)',anchor);
      const rows=await query.orderBy('u.display_name',sort).orderBy('u.id',sort).limit(limit+1) as Array<AdminUser&{role_name:string;role_protected:boolean;role_active:boolean}>;
      const visible=rows.slice(0,limit),sensitiveRoles=new Set<string>();
      const canAssign=includeSummary&&actor.actions.includes('locations.assign_scope');
      if(canAssign&&!actor.role.protected&&visible.length){
        const sensitive=await tx('identity_role_actions as g').join('identity_actions as a','a.action_key','g.action_key').whereIn('g.role_id',[...new Set(visible.map(row=>row.role_id))]).where({'a.delivered':true,'a.sensitive':true}).distinct('g.role_id') as {role_id:string}[];
        for(const row of sensitive)sensitiveRoles.add(row.role_id);
      }
      const assignmentSummary=includeSummary&&actor.role.protected&&actor.actions.includes('locations.view')&&this.locationSummary?await this.locationSummary(tx,actor,visible.filter(row=>!row.role_protected).map(row=>row.id)):undefined;
      const items=visible.map(row=>{
        const base={id:row.id,name:row.display_name,mobileDisplay:maskMobile(row.mobile_e164),role:{id:row.role_id,name:row.role_name},active:row.active,version:String(row.version),protected:row.role_protected};
        if(!includeSummary)return base;
        const allowedActions=userAllowedActions(row,{protected:row.role_protected},actor);
        if(canAssign&&!row.role_protected&&row.id!==actor.user.id&&row.active&&row.role_active&&!sensitiveRoles.has(row.role_id))allowedActions.push('locations.assign_scope');
        return {...base,roleActive:row.role_active,allowedActions,createdAt:new Date(row.created_at).toISOString(),...(assignmentSummary?{locationSummary:row.role_protected?{allLocations:true,branches:0,warehouses:0,firstBranch:null,firstWarehouse:null}:{allLocations:false,...(assignmentSummary.get(row.id)??{branches:0,warehouses:0,firstBranch:null,firstWarehouse:null})}}:{})};
      });
      const last=rows.length>limit?rows[limit-1]:undefined;
      return {items,nextCursor:last?encodeCursor(keys.cursor,binding,[last.display_name,last.id]):null,...(totals?{summary:totals,locationFiltersAvailable:actor.role.protected&&actor.actions.includes('locations.view')&&!!this.locationUsers}:{})};
    });
  }
  async user(req:IdentityRequest,value:unknown){
    const target=id(value);
    return this.auth.authorize(req.token,{actions:[A.userView],interactive:true},async(tx,actor)=>{
      const {user,role}=await visibleUser(tx,actor,target);
      const grants=this.portal&&!role.protected?await roleGrants(tx,role):undefined;
      const result={...detail(user,role,actor),...(this.portal?{employeePortal:!!grants?.some(g=>g.action_key===PORTAL)}:{})};
      if(actor.actions.includes('locations.assign_scope')){try{await assertVisibleScopeTarget(tx,actor,user,role,grants);result.allowedActions.push('locations.assign_scope');}catch(e){if(!(e instanceof ApiFault)||![403,404,409].includes(e.status))throw e;}}
      return result;});
  }
  async options(req:IdentityRequest,input:unknown){
    const {q,limit,cursor}=pageInput(input,['search']),search=searchText(q.search),keys=requireAdminKeys(this.env);
    return this.auth.authorize(req.token,{actions:[A.userAssign],interactive:true},async(tx,actor)=>{
      if(!actor.actions.includes(A.userCreate)&&!actor.actions.includes(A.userEdit))throw denied();
      const binding=cursorBinding(keys.cursor,actor,'role-options',{search,limit}),anchor=decodeCursor(keys.cursor,binding,cursor);
      const query=limitRoleQuery(tx('identity_roles as r').select('r.id','r.name','r.name_key'),actor,'r',true);
      if(this.portal)query.select(tx.raw("EXISTS(SELECT 1 FROM identity_role_actions g JOIN identity_actions a ON a.action_key=g.action_key WHERE g.role_id=r.id AND a.delivered AND a.action_key=?) AS employee_portal",[PORTAL]));
      if(search)query.whereRaw("r.name_key LIKE lower(?) ESCAPE '!'",[prefixPattern(search)]);
      if(anchor)query.whereRaw('(r.name_key,r.id) > (?,?::uuid)',anchor);
      const rows=await query.orderBy('r.name_key').orderBy('r.id').limit(limit+1) as Array<Pick<AdminRole,'id'|'name'|'name_key'>&{employee_portal?:boolean}>;
      const last=rows.length>limit?rows[limit-1]:undefined;
      return {items:rows.slice(0,limit).map(x=>({id:x.id,name:x.name,...(this.portal?{employeePortal:x.employee_portal===true}:{})})),nextCursor:last?encodeCursor(keys.cursor,binding,[last.name_key,last.id]):null};
    });
  }
  async createUser(req:IdentityRequest,body:unknown){
    const x=createInput(body,!!this.portal),keys=requireAdminKeys(this.env),hash=changeDigest(keys.operation,A.userCreate,null,x);
    try{return await this.auth.authorize(req.token,{mutation:true,exclusive:true,csrf:req.csrf,actions:[A.userCreate,A.userAssign]},async(tx,actor)=>{
      const previous=await operationLookup(tx,actor,A.userCreate,x.requestKey,hash,async()=>{await this.portal?.authorizeReceipt(tx,actor,x.requestKey,A.userCreate);});
      if(previous){const {user,role}=await visibleUser(tx,actor,previous.result_ref);const grants=await roleGrants(tx,role);assertCeiling(actor,grants.map(k=>k.action_key),grants.filter(k=>k.sensitive).map(k=>k.action_key));return detail(user,role,actor);}
      const role=await eligibleRole(tx,actor,x.roleId),newId=randomUUID(),needsPortal=x.active&&await hasPortal(tx,role);
      if(needsPortal){this.receivingPortal();if(!x.employeePortalInitialBranchId)throw invalid('employeePortalInitialBranchId','Choose an authorized active workplace before granting employee portal access.');}
      else noBindings(x.employeePortalInitialBranchId);
      await lockPortalAccounts(tx,[role.id],[]);
      const [user]=await tx<AdminUser>('identity_users').insert({id:newId,display_name:x.name,mobile_e164:x.mobile,role_id:role.id,active:x.active}).returning('*');
      if(needsPortal)await this.receivingPortal().bindInitial(tx,actor,targetFor(user),x.employeePortalInitialBranchId!,x.requestKey,A.userCreate);
      await tx('identity_roles').where({id:role.id}).update({assignment_revision:tx.raw('assignment_revision + 1'),updated_at:tx.fn.now()});
      const policy=await bumpPolicy(tx);
      await audit(tx,actor,A.userCreate,'user',newId,{name:x.name,mobile:maskMobile(x.mobile),role:role.name,active:x.active},policy,x.requestKey,keys.operation);
      await completeOperation(tx,actor,A.userCreate,x.requestKey,hash,'user',newId,String(user.version));
      return detail(user,role,actor);
    });}catch(e){mapWriteError(e);}
  }
  async editUser(req:IdentityRequest,value:unknown,body:unknown){
    const target=id(value),x=editInput(body,!!this.portal),keys=requireAdminKeys(this.env),hash=changeDigest(keys.operation,A.userEdit,target,x);
    try{return await this.auth.authorize(req.token,{mutation:true,exclusive:true,csrf:req.csrf,actions:[A.userEdit]},async(tx,actor)=>{
      const previous=await operationLookup(tx,actor,A.userEdit,x.requestKey,hash,async()=>{await this.portal?.authorizeReceipt(tx,actor,x.requestKey,A.userEdit);});
      if(previous){const current=await visibleUser(tx,actor,previous.result_ref);if(x.roleId!==undefined){requireActions(actor,A.userAssign);const grants=await roleGrants(tx,current.role);assertCeiling(actor,grants.map(k=>k.action_key),grants.filter(k=>k.sensitive).map(k=>k.action_key));}return detail(current.user,current.role,actor);}
      const {user,role}=await visibleUser(tx,actor,target);
      if(role.protected&&(!actor.role.protected||actor.user.id!==user.id))throw protectedAccount();
      if(String(user.version)!==x.expectedVersion)throw stale();
      const nextName=x.name??user.display_name,nextMobile=x.mobile??user.mobile_e164,nextRoleId=x.roleId??user.role_id;
      const roleChanged=nextRoleId!==user.role_id,mobileChanged=nextMobile!==user.mobile_e164;
      let selected=role;
      if(roleChanged){
        requireActions(actor,A.userAssign);if(role.protected)throw protectedAccount();if(actor.user.id===target)throw denied();
        const oldKeys=await roleGrants(tx,role);assertCeiling(actor,oldKeys.map(k=>k.action_key));
        selected=await eligibleRole(tx,actor,nextRoleId);
      }
      if(mobileChanged&&(!x.identityChecked||(!actor.role.protected&&actor.user.id===target)))throw invalid('identityChecked','Confirm the user’s identity before changing the mobile number.');
      if(user.active&&!selected.active)throw inactiveRole();
      if(nextName===user.display_name&&!mobileChanged&&!roleChanged)throw invalid('request','No changes to save.');
      const needsPortal=roleChanged&&user.active&&await hasPortal(tx,selected),losesPortal=roleChanged&&user.active&&await hasPortal(tx,role)&&!needsPortal;
      if(needsPortal){await lockPortalAccounts(tx,[role.id,selected.id],[user.id]);await this.bindPortal(tx,actor,[targetFor(user)],x.employeePortalBindings,x.requestKey,A.userEdit);}else noBindings(x.employeePortalBindings);
      if(losesPortal)await this.receivingPortal().revoke(tx,actor,[targetFor(user)],x.requestKey);
      const fields:Record<string,unknown>={};
      if(nextName!==user.display_name)fields.name={before:user.display_name,after:nextName};
      if(mobileChanged)fields.mobile={before:maskMobile(user.mobile_e164),after:maskMobile(nextMobile)};
      if(roleChanged)fields.role={before:role.name,after:selected.name};
      const [updated]=await tx<AdminUser>('identity_users').where({id:target,version:user.version}).update({display_name:nextName,mobile_e164:nextMobile,role_id:nextRoleId,version:nextVersion(String(user.version)),security_version:mobileChanged||roleChanged?nextVersion(String(user.security_version)):user.security_version,updated_at:tx.fn.now()}).returning('*');
      if(!updated)throw stale();
      if(roleChanged)for(const rid of [role.id,selected.id].sort())await tx('identity_roles').where({id:rid}).update({assignment_revision:tx.raw('assignment_revision + 1'),updated_at:tx.fn.now()});
      // Session binding and OTP security_version are authoritative; also revoke existing session rows.
      if(mobileChanged||roleChanged)await tx('identity_sessions').where({user_id:target}).whereNull('revoked_at').update({revoked_at:tx.fn.now()});
      const policy=await bumpPolicy(tx);
      await audit(tx,actor,A.userEdit,'user',target,fields,policy,x.requestKey,keys.operation);
      await completeOperation(tx,actor,A.userEdit,x.requestKey,hash,'user',target,String(updated.version));
      return detail(updated,selected,actor);
    });}catch(e){mapWriteError(e);}
  }
  async userStatus(req:IdentityRequest,value:unknown,body:unknown){
    const target=id(value),x=userStatusInput(body,!!this.portal),keys=requireAdminKeys(this.env),hash=changeDigest(keys.operation,A.userStatus,target,x);
    return this.auth.authorize(req.token,{mutation:true,exclusive:true,csrf:req.csrf,actions:[A.userStatus]},async(tx,actor)=>{
      const previous=await operationLookup(tx,actor,A.userStatus,x.requestKey,hash,async()=>{await this.portal?.authorizeReceipt(tx,actor,x.requestKey,A.userStatus);});
      const {user,role}=await visibleUser(tx,actor,target);
      if(previous){return detail(user,role,actor);}
      assertUserStatus({protected:role.protected,active:user.active,roleActive:role.active,version:String(user.version)},x);
      const portalRole=await hasPortal(tx,role);
      if(x.active&&portalRole){await eligibleRole(tx,actor,role.id);await lockPortalAccounts(tx,[role.id],[user.id]);await this.bindPortal(tx,actor,[targetFor(user)],x.employeePortalBindings,x.requestKey,A.userStatus);}else noBindings(x.employeePortalBindings);
      if(!x.active&&portalRole)await this.receivingPortal().revoke(tx,actor,[targetFor(user)],x.requestKey);
      const [updated]=await tx<AdminUser>('identity_users').where({id:target,version:user.version}).update({active:x.active,version:nextVersion(String(user.version)),security_version:nextVersion(String(user.security_version)),updated_at:tx.fn.now()}).returning('*');
      if(!updated)throw stale();
      await tx('identity_roles').where({id:role.id}).update({assignment_revision:tx.raw('assignment_revision + 1'),updated_at:tx.fn.now()});
      await tx('identity_sessions').where({user_id:target}).whereNull('revoked_at').update({revoked_at:tx.fn.now()});
      const policy=await bumpPolicy(tx);
      await audit(tx,actor,A.userStatus,'user',target,{active:{before:user.active,after:x.active}},policy,x.requestKey,keys.operation);
      await completeOperation(tx,actor,A.userStatus,x.requestKey,hash,'user',target,String(updated.version));
      return detail(updated,role,actor);
    });
  }
  async userHistory(req:IdentityRequest,value:unknown,input:unknown){
    const target=id(value),{limit,cursor}=pageInput(input),keys=requireAdminKeys(this.env);
    return this.auth.authorize(req.token,{actions:[A.userView,A.userHistory],interactive:true},async(tx,actor)=>{
      await visibleUser(tx,actor,target);
      const binding=cursorBinding(keys.cursor,actor,'user-history',{target,limit}),anchor=decodeCursor(keys.cursor,binding,cursor);
      const result=await historyRows(tx,'user',target,limit,anchor);
      return {items:result.items,nextCursor:result.anchor?encodeCursor(keys.cursor,binding,result.anchor):null};
    });
  }

  async roles(req:IdentityRequest,input:unknown){
    const {q,limit,cursor}=pageInput(input,['search','active','includeSummary','sort','protected']),search=searchText(q.search),active=queryActive(q.active),protectedOnly=queryActive(q.protected),includeSummary=parseSummaryFlag(q.includeSummary),sort=parseDirectorySort(q.sort),keys=requireAdminKeys(this.env);
    return this.auth.authorize(req.token,{actions:[A.roleView],interactive:true},async(tx,actor)=>{
      const binding=cursorBinding(keys.cursor,actor,'roles',{search,active,limit,...(protectedOnly!==undefined?{protected:protectedOnly}:{}),...(sort==='desc'?{sort}:{})}),anchor=decodeCursor(keys.cursor,binding,cursor);
      const grants=tx('identity_role_actions as g').join('identity_actions as a','a.action_key','g.action_key').where('a.delivered',true).select('g.role_id').count('* as permission_count').groupBy('g.role_id').as('gc');
      const members=tx('identity_users').select('role_id').count('* as assigned_count').groupBy('role_id').as('uc');
      const query=limitRoleQuery(tx('identity_roles as r'),actor,'r');
      if(active!==undefined)query.where('r.active',active);if(protectedOnly!==undefined)query.where('r.protected',protectedOnly);
      if(search)query.whereRaw("r.name_key LIKE lower(?) ESCAPE '!'",[prefixPattern(search)]);
      const totals=includeSummary?await directorySummary(tx,query,'r'):undefined;
      query.leftJoin(grants,'gc.role_id','r.id').leftJoin(members,'uc.role_id','r.id').select('r.*','gc.permission_count','uc.assigned_count');
      if(anchor)query.whereRaw(sort==='desc'?'(r.name_key,r.id) < (?,?::uuid)':'(r.name_key,r.id) > (?,?::uuid)',anchor);
      const rows=await query.orderBy('r.name_key',sort).orderBy('r.id',sort).limit(limit+1) as Array<AdminRole&{permission_count:string|number|null;assigned_count:string|number|null}>,catalog=await allActions(tx),rootCount=catalog.length;
      const visible=rows.slice(0,limit),blockedCopy=new Set<string>();
      const canCopy=includeSummary&&actor.actions.includes(A.roleCreate)&&actor.actions.includes(A.roleGrants);
      if(canCopy&&visible.length){
        const blocked=catalog.filter(a=>!assignableAction(actor,a)).map(a=>a.action_key);
        if(blocked.length){
          const matches=await tx('identity_role_actions').whereIn('role_id',visible.map(r=>r.id)).whereIn('action_key',blocked).distinct('role_id') as {role_id:string}[];
          for(const row of matches)blockedCopy.add(row.role_id);
        }
      }
      const last=rows.length>limit?rows[limit-1]:undefined;
      return {items:visible.map(r=>({...roleSummary(r,r.protected?rootCount:Number(r.permission_count??0),Number(r.assigned_count??0)),...(includeSummary?{allowedActions:roleAllowedActions(r,actor),canCopy:canCopy&&!r.protected&&r.active&&!blockedCopy.has(r.id)}:{})})),nextCursor:last?encodeCursor(keys.cursor,binding,[last.name_key,last.id]):null,...(totals?{summary:totals}:{})};
    });
  }
  async role(req:IdentityRequest,value:unknown){
    const target=id(value);
    return this.auth.authorize(req.token,{actions:[A.roleView],interactive:true},async(tx,actor)=>roleDetail(tx,await visibleRole(tx,actor,target),actor));
  }
  async actions(req:IdentityRequest){
    return this.auth.authorize(req.token,{interactive:true},async(tx,actor)=>{
      if(!actor.actions.includes(A.roleView)&&!actor.actions.includes(A.roleGrants))throw denied();
      const catalog=await allActions(tx),groups=new Map<string,Map<string,{key:string;label:string;kind:string;assignable:boolean}[]>>();
      for(const a of catalog){
        const label=a.module_key==='identity'?'Identity and access':a.module_key==='locations'?'Branch and warehouse access':a.module_key==='employees'?'Employees':a.module_key==='attendance'?'Attendance':a.module_key==='products'?'Products':a.module_key==='inventory'?'Inventory':a.module_key==='purchases'?'Purchases and suppliers':a.module_key==='delivery'?'Booking and delivery':a.module_key==='reporting'?'Reports':a.module_key;
        if(!groups.has(label))groups.set(label,new Map());const features=groups.get(label)!;
        if(!features.has(a.feature_label))features.set(a.feature_label,[]);
        features.get(a.feature_label)!.push({key:a.action_key,label:a.label,kind:a.kind,assignable:assignableAction(actor,a)});
      }
      return {groups:[...groups].map(([moduleLabel,features])=>({moduleLabel,features:[...features].map(([label,actions])=>({label,actions}))}))};
    });
  }
  async createRole(req:IdentityRequest,body:unknown){
    const x=roleCreateInput(body),keys=requireAdminKeys(this.env),hash=changeDigest(keys.operation,A.roleCreate,null,x);
    try{return await this.auth.authorize(req.token,{mutation:true,exclusive:true,csrf:req.csrf,actions:[A.roleCreate,A.roleGrants]},async(tx,actor)=>{
      const previous=await operationLookup(tx,actor,A.roleCreate,x.requestKey,hash);
      if(previous)return roleDetail(tx,await visibleRole(tx,actor,previous.result_ref),actor);
      if(x.copyFromRoleId){requireActions(actor,A.roleView);const source=await visibleRole(tx,actor,x.copyFromRoleId);if(source.protected)throw protectedAccount();if(!source.active)throw invalid('copyFromRoleId','Select an active ordinary role to copy.');await validateGrants(tx,actor,(await roleGrants(tx,source)).map(a=>a.action_key));}
      const selected=await validateGrants(tx,actor,x.actionKeys),target=randomUUID();
      if(x.actionKeys.includes(PORTAL))this.receivingPortal();
      const [role]=await tx<AdminRole>('identity_roles').insert({id:target,name:x.name,name_key:tx.raw('lower(?)',[x.name]),description:x.description,active:true}).returning('*');
      await replaceGrants(tx,target,x.actionKeys,actor.user.id);
      const policy=await bumpPolicy(tx);
      await audit(tx,actor,A.roleCreate,'role',target,{name:x.name,description:x.description,permissions:selected.map(a=>a.label)},policy,x.requestKey,keys.operation);
      await completeOperation(tx,actor,A.roleCreate,x.requestKey,hash,'role',target,String(role.version));
      return roleDetail(tx,role,actor);
    });}catch(e){mapWriteError(e);}
  }
  async editRole(req:IdentityRequest,value:unknown,body:unknown){
    const target=id(value),x=roleEditInput(body,!!this.portal),keys=requireAdminKeys(this.env),hash=changeDigest(keys.operation,A.roleEdit,target,x);
    try{return await this.auth.authorize(req.token,{mutation:true,exclusive:true,csrf:req.csrf,actions:[A.roleEdit]},async(tx,actor)=>{
      if(x.actionKeys!==undefined)requireActions(actor,A.roleGrants);
      const previous=await operationLookup(tx,actor,A.roleEdit,x.requestKey,hash,async()=>{await this.portal?.authorizeReceipt(tx,actor,x.requestKey,A.roleEdit);});
      const role=await visibleRole(tx,actor,target);assertRoleMutable(actor.role.id,role);
      if(previous){return roleDetail(tx,role,actor);}
      if(String(role.version)!==x.expectedVersion)throw stale();
      const existing=await roleGrants(tx,role),oldKeys=existing.map(a=>a.action_key).sort();
      const fields:Record<string,unknown>={},patch:Record<string,unknown>={};
      if(x.actionKeys===undefined)noBindings(x.employeePortalBindings);
      if(x.name!==undefined&&x.name!==role.name){patch.name=x.name;patch.name_key=tx.raw('lower(?)',[x.name]);fields.name={before:role.name,after:x.name};}
      if(x.description!==undefined&&x.description!==role.description){patch.description=x.description;fields.description={before:role.description,after:x.description};}
      if(x.actionKeys!==undefined){
        assertAssignmentRevision(String(role.assignment_revision),x.expectedAssignmentRevision!);
        const selected=await validateGrants(tx,actor,x.actionKeys);
        const addsPortal=!oldKeys.includes(PORTAL)&&x.actionKeys.includes(PORTAL),removesPortal=oldKeys.includes(PORTAL)&&!x.actionKeys.includes(PORTAL);
        if(addsPortal){this.receivingPortal();if(role.active)await this.bindPortal(tx,actor,await activeTargets(tx,target,true),x.employeePortalBindings,x.requestKey,A.roleEdit);else noBindings(x.employeePortalBindings);}else noBindings(x.employeePortalBindings);
        if(removesPortal&&role.active)await this.receivingPortal().revoke(tx,actor,await activeTargets(tx,target,true),x.requestKey);
        if(JSON.stringify(oldKeys)!==JSON.stringify(x.actionKeys)){
          await replaceGrants(tx,target,x.actionKeys,actor.user.id);
          fields.permissions={before:existing.map(a=>a.label),after:selected.map(a=>a.label)};
        }
      }
      if(!Object.keys(fields).length)throw invalid('request','No changes to save.');
      const [updated]=await tx<AdminRole>('identity_roles').where({id:target,version:role.version}).update({...patch,version:nextVersion(String(role.version)),updated_at:tx.fn.now()}).returning('*');
      if(!updated)throw stale();
      const policy=await bumpPolicy(tx);
      await audit(tx,actor,A.roleEdit,'role',target,fields,policy,x.requestKey,keys.operation);
      await completeOperation(tx,actor,A.roleEdit,x.requestKey,hash,'role',target,String(updated.version));
      return roleDetail(tx,updated,actor);
    });}catch(e){mapWriteError(e);}
  }
  async roleStatus(req:IdentityRequest,value:unknown,body:unknown){
    const target=id(value),x=roleStatusInput(body,!!this.portal),keys=requireAdminKeys(this.env),hash=changeDigest(keys.operation,A.roleStatus,target,x);
    return this.auth.authorize(req.token,{mutation:true,exclusive:true,csrf:req.csrf,actions:[A.roleStatus,A.roleGrants]},async(tx,actor)=>{
      const previous=await operationLookup(tx,actor,A.roleStatus,x.requestKey,hash,async()=>{await this.portal?.authorizeReceipt(tx,actor,x.requestKey,A.roleStatus);});
      const role=await visibleRole(tx,actor,target);assertRoleMutable(actor.role.id,role);
      if(previous){return roleDetail(tx,role,actor);}
      const assignedCount=await countAssigned(tx,target);
      assertRoleStatus({active:role.active,protected:role.protected,version:String(role.version),assignmentRevision:String(role.assignment_revision),assignedCount},x);
      const portalRole=await hasPortal(tx,role);
      if(x.active&&portalRole){const grants=await roleGrants(tx,role);assertCeiling(actor,grants.map(g=>g.action_key),grants.filter(g=>g.sensitive).map(g=>g.action_key));await this.bindPortal(tx,actor,await activeTargets(tx,target,true),x.employeePortalBindings,x.requestKey,A.roleStatus);}else noBindings(x.employeePortalBindings);
      if(!x.active&&portalRole)await this.receivingPortal().revoke(tx,actor,await activeTargets(tx,target,true),x.requestKey);
      const [updated]=await tx<AdminRole>('identity_roles').where({id:target,version:role.version,assignment_revision:role.assignment_revision}).update({active:x.active,version:nextVersion(String(role.version)),auth_epoch:nextVersion(String(role.auth_epoch)),updated_at:tx.fn.now()}).returning('*');
      if(!updated)throw stale();
      // Role epoch denies every old session; account security version also prevents pre-deactivation OTP from becoming valid again.
      await tx('identity_users').where({role_id:target}).update({security_version:tx.raw('security_version + 1'),updated_at:tx.fn.now()});
      const policy=await bumpPolicy(tx);
      await audit(tx,actor,A.roleStatus,'role',target,{active:{before:role.active,after:x.active}},policy,x.requestKey,keys.operation);
      await completeOperation(tx,actor,A.roleStatus,x.requestKey,hash,'role',target,String(updated.version));
      return roleDetail(tx,updated,actor);
    });
  }
  async roleUsers(req:IdentityRequest,value:unknown,input:unknown){
    const target=id(value),{limit,cursor}=pageInput(input),keys=requireAdminKeys(this.env);
    return this.auth.authorize(req.token,{actions:[A.roleView,A.roleUsers],interactive:true},async(tx,actor)=>{
      const role=await visibleRole(tx,actor,target),binding=cursorBinding(keys.cursor,actor,'role-users',{target,limit,revision:String(role.assignment_revision)}),anchor=decodeCursor(keys.cursor,binding,cursor);
      const q=tx<AdminUser>('identity_users').where({role_id:target}).select('id','display_name','active','version','role_id');
      if(actor.actions.includes(A.userView))q.select('mobile_e164');
      if(anchor)q.whereRaw('(display_name,id) > (?,?::uuid)',anchor);
      const rows=await q.orderBy('display_name').orderBy('id').limit(limit+1) as Array<Pick<AdminUser,'id'|'display_name'|'active'|'version'|'role_id'>&{mobile_e164?:string}>;
      const items=rows.slice(0,limit).map(u=>({id:u.id,name:u.display_name,mobileDisplay:actor.actions.includes(A.userView)&&u.mobile_e164?maskMobile(u.mobile_e164):'',role:{id:role.id,name:role.name},active:u.active,version:String(u.version),protected:role.protected}));
      const last=rows.length>limit?rows[limit-1]:undefined;
      return {items,nextCursor:last?encodeCursor(keys.cursor,binding,[last.display_name,last.id]):null};
    });
  }
  async roleHistory(req:IdentityRequest,value:unknown,input:unknown){
    const target=id(value),{limit,cursor}=pageInput(input),keys=requireAdminKeys(this.env);
    return this.auth.authorize(req.token,{actions:[A.roleView,A.roleHistory],interactive:true},async(tx,actor)=>{
      await visibleRole(tx,actor,target);
      const binding=cursorBinding(keys.cursor,actor,'role-history',{target,limit}),anchor=decodeCursor(keys.cursor,binding,cursor);
      const result=await historyRows(tx,'role',target,limit,anchor);
      return {items:result.items,nextCursor:result.anchor?encodeCursor(keys.cursor,binding,result.anchor):null};
    });
  }
  async operation(req:IdentityRequest,value:unknown,input:unknown){
    const key=id(value,'requestKey'),q=objectFields(input,['action']);
    if(typeof q.action!=='string')throw absent();
    return this.auth.authorize(req.token,{interactive:true},async(tx,actor)=>{const result=await operationStatus(tx,actor,q.action as string,key);await this.portal?.authorizeReceipt(tx,actor,key,q.action as string);return result;});
  }
}
