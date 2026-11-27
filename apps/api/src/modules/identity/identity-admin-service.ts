import {randomUUID} from 'node:crypto';
import {ApiFault} from '../../platform/http-fault.ts';
import {scopeTarget} from './public.ts';
import {IdentityAuthService} from './auth-service.ts';
import type {AuthorizedIdentity} from './auth-service.ts';
import {A,absent,assertCeiling,bool,createInput,cursorBinding,decodeCursor,denied,editInput,encodeCursor,id,inactiveRole,invalid,maskMobile,mobilePrefix,nextVersion,objectFields,pageInput,prefixPattern,protectedAccount,queryActive,requireActions,searchText,stale,userStatusInput,assertUserStatus,roleCreateInput,roleEditInput,assertRoleMutable,assertAssignmentRevision,exceeds,roleStatusInput,assertRoleStatus} from './identity-admin-policy.ts';
import {audit,bumpPolicy,changeDigest,completeOperation,eligibleRole,historyRows,limitRoleQuery,mapWriteError,operationLookup,operationStatus,requireAdminKeys,roleGrants,visibleUser,visibleRole,allActions} from './identity-admin-common.ts';
import type {AdminRole,AdminUser,Tx} from './identity-admin-common.ts';

export type IdentityRequest={token:unknown;csrf?:unknown};
function summary(u:AdminUser,r:AdminRole,full=false){return {id:u.id,name:u.display_name,mobileDisplay:full?u.mobile_e164:maskMobile(u.mobile_e164),role:{id:r.id,name:r.name},active:u.active,version:String(u.version),protected:r.protected};}
function detail(u:AdminUser,r:AdminRole,actor:AuthorizedIdentity){
  const allow:string[]=[A.userView,A.userHistory,A.userEdit,A.userAssign,A.userStatus].filter(k=>actor.actions.includes(k)&&(!r.protected||k===A.userView||k===A.userHistory||(actor.role.protected&&actor.user.id===u.id&&k===A.userEdit)));
  if(!actor.role.protected&&actor.user.id===u.id){const i=allow.indexOf(A.userAssign);if(i>=0)allow.splice(i,1);}
  return {...summary(u,r,true),roleActive:r.active,allowedActions:allow,createdAt:new Date(u.created_at).toISOString(),updatedAt:new Date(u.updated_at).toISOString()};
}

function roleSummary(r:AdminRole,permissionCount:number,assignedCount:number){return {id:r.id,name:r.name,description:r.description,active:r.active,protected:r.protected,permissionCount,assignedCount,version:String(r.version),assignmentRevision:String(r.assignment_revision)};}
async function countAssigned(tx:Tx,roleId:string){const row=await tx('identity_users').where({role_id:roleId}).count('* as n').first();return Number(row?.n??0);}
async function roleDetail(tx:Tx,r:AdminRole,actor:AuthorizedIdentity){
  const grants=await roleGrants(tx,r),mutable=!r.protected&&r.id!==actor.role.id;
  const allowed:string[]=[A.roleView,A.roleHistory,A.roleUsers].filter(k=>actor.actions.includes(k));
  if(mutable&&actor.actions.includes(A.roleEdit))allowed.push(A.roleEdit);
  if(mutable&&actor.actions.includes(A.roleGrants))allowed.push(A.roleGrants);
  if(mutable&&actor.actions.includes(A.roleStatus)&&actor.actions.includes(A.roleGrants))allowed.push(A.roleStatus);
  return {...roleSummary(r,grants.length,await countAssigned(tx,r.id)),actionKeys:grants.map(g=>g.action_key),allowedActions:allowed,template:r.protected?'Protected template':r.template_key?'Default template':'Custom role'};
}
async function validateGrants(tx:Tx,actor:AuthorizedIdentity,keys:readonly string[]){
  const catalog=await allActions(tx),selected=catalog.filter(a=>keys.includes(a.action_key));
  if(selected.length!==keys.length)throw invalid('actionKeys','Select only currently delivered permissions.');
  assertCeiling(actor,selected.map(a=>a.action_key),selected.filter(a=>a.sensitive).map(a=>a.action_key));
  return selected;
}
async function replaceGrants(tx:Tx,roleId:string,keys:readonly string[],actorId:string){
  // Replace delivered grants only; never broaden or delete not-yet-delivered receiving-owner policy.
  await tx('identity_role_actions').where({role_id:roleId}).whereIn('action_key',tx('identity_actions').where({delivered:true}).select('action_key')).del();
  if(keys.length)await tx('identity_role_actions').insert(keys.map(action_key=>({role_id:roleId,action_key,granted_by:actorId})));
}

export class IdentityAdminService{
  private readonly auth:IdentityAuthService;
  private readonly env:Readonly<Record<string,string|undefined>>;
  constructor(auth:IdentityAuthService,env:Readonly<Record<string,string|undefined>>){
    this.auth=auth;this.env=env;
  }
  async users(req:IdentityRequest,input:unknown){
    const {q,limit,cursor}=pageInput(input,['search','roleId','active']),search=searchText(q.search),roleId=q.roleId===undefined?undefined:id(q.roleId,'roleId'),active=queryActive(q.active),keys=requireAdminKeys(this.env);
    return this.auth.authorize(req.token,{actions:[A.userView],interactive:true},async(tx,actor)=>{
      const binding=cursorBinding(keys.cursor,actor,'users',{search,roleId,active,limit}),anchor=decodeCursor(keys.cursor,binding,cursor);
      const query=limitRoleQuery(tx('identity_users as u').join('identity_roles as r','r.id','u.role_id').select('u.*','r.name as role_name','r.protected as role_protected'),actor,'r');
      if(roleId)query.where('u.role_id',roleId);if(active!==undefined)query.where('u.active',active);
      if(search){const mobile=mobilePrefix(search);query.where(function(){this.whereRaw("lower(u.display_name) LIKE lower(?) ESCAPE '!'",[prefixPattern(search)]);if(mobile)this.orWhere('u.mobile_e164','like',mobile+'%');});}
      if(anchor)query.whereRaw('(u.display_name,u.id) > (?,?::uuid)',anchor);
      const rows=await query.orderBy('u.display_name').orderBy('u.id').limit(limit+1) as Array<AdminUser&{role_name:string;role_protected:boolean}>;
      const items=rows.slice(0,limit).map(row=>({id:row.id,name:row.display_name,mobileDisplay:maskMobile(row.mobile_e164),role:{id:row.role_id,name:row.role_name},active:row.active,version:String(row.version),protected:row.role_protected}));
      const last=rows.length>limit?rows[limit-1]:undefined;
      return {items,nextCursor:last?encodeCursor(keys.cursor,binding,[last.display_name,last.id]):null};
    });
  }
  async user(req:IdentityRequest,value:unknown){
    const target=id(value);
    return this.auth.authorize(req.token,{actions:[A.userView],interactive:true},async(tx,actor)=>{const {user,role}=await visibleUser(tx,actor,target);const result=detail(user,role,actor);
      if(actor.actions.includes('locations.assign_scope')){try{await scopeTarget(tx,actor,target);result.allowedActions.push('locations.assign_scope');}catch(e){if(!(e instanceof ApiFault)||![403,404,409].includes(e.status))throw e;}}
      return result;});
  }
  async options(req:IdentityRequest,input:unknown){
    const {q,limit,cursor}=pageInput(input,['search']),search=searchText(q.search),keys=requireAdminKeys(this.env);
    return this.auth.authorize(req.token,{actions:[A.userAssign],interactive:true},async(tx,actor)=>{
      if(!actor.actions.includes(A.userCreate)&&!actor.actions.includes(A.userEdit))throw denied();
      const binding=cursorBinding(keys.cursor,actor,'role-options',{search,limit}),anchor=decodeCursor(keys.cursor,binding,cursor);
      const query=limitRoleQuery(tx('identity_roles as r').select('r.id','r.name','r.name_key'),actor,'r',true);
      if(search)query.whereRaw("r.name_key LIKE lower(?) ESCAPE '!'",[prefixPattern(search)]);
      if(anchor)query.whereRaw('(r.name_key,r.id) > (?,?::uuid)',anchor);
      const rows=await query.orderBy('r.name_key').orderBy('r.id').limit(limit+1) as Array<Pick<AdminRole,'id'|'name'|'name_key'>>;
      const last=rows.length>limit?rows[limit-1]:undefined;
      return {items:rows.slice(0,limit).map(x=>({id:x.id,name:x.name})),nextCursor:last?encodeCursor(keys.cursor,binding,[last.name_key,last.id]):null};
    });
  }
  async createUser(req:IdentityRequest,body:unknown){
    const x=createInput(body),keys=requireAdminKeys(this.env),hash=changeDigest(keys.operation,A.userCreate,null,x);
    try{return await this.auth.authorize(req.token,{mutation:true,exclusive:true,csrf:req.csrf,actions:[A.userCreate,A.userAssign]},async(tx,actor)=>{
      const previous=await operationLookup(tx,actor,A.userCreate,x.requestKey,hash);
      if(previous){const {user,role}=await visibleUser(tx,actor,previous.result_ref);const grants=await roleGrants(tx,role);assertCeiling(actor,grants.map(k=>k.action_key),grants.filter(k=>k.sensitive).map(k=>k.action_key));return detail(user,role,actor);}
      const role=await eligibleRole(tx,actor,x.roleId),newId=randomUUID();
      const [user]=await tx<AdminUser>('identity_users').insert({id:newId,display_name:x.name,mobile_e164:x.mobile,role_id:role.id,active:x.active}).returning('*');
      await tx('identity_roles').where({id:role.id}).update({assignment_revision:tx.raw('assignment_revision + 1'),updated_at:tx.fn.now()});
      const policy=await bumpPolicy(tx);
      await audit(tx,actor,A.userCreate,'user',newId,{name:x.name,mobile:maskMobile(x.mobile),role:role.name,active:x.active},policy,x.requestKey,keys.operation);
      await completeOperation(tx,actor,A.userCreate,x.requestKey,hash,'user',newId,String(user.version));
      return detail(user,role,actor);
    });}catch(e){mapWriteError(e);}
  }
  async editUser(req:IdentityRequest,value:unknown,body:unknown){
    const target=id(value),x=editInput(body),keys=requireAdminKeys(this.env),hash=changeDigest(keys.operation,A.userEdit,target,x);
    try{return await this.auth.authorize(req.token,{mutation:true,exclusive:true,csrf:req.csrf,actions:[A.userEdit]},async(tx,actor)=>{
      const previous=await operationLookup(tx,actor,A.userEdit,x.requestKey,hash);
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
    const target=id(value),x=userStatusInput(body),keys=requireAdminKeys(this.env),hash=changeDigest(keys.operation,A.userStatus,target,x);
    return this.auth.authorize(req.token,{mutation:true,exclusive:true,csrf:req.csrf,actions:[A.userStatus]},async(tx,actor)=>{
      const previous=await operationLookup(tx,actor,A.userStatus,x.requestKey,hash);
      const {user,role}=await visibleUser(tx,actor,target);
      if(previous)return detail(user,role,actor);
      assertUserStatus({protected:role.protected,active:user.active,roleActive:role.active,version:String(user.version)},x);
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
    const {q,limit,cursor}=pageInput(input,['search','active']),search=searchText(q.search),active=queryActive(q.active),keys=requireAdminKeys(this.env);
    return this.auth.authorize(req.token,{actions:[A.roleView],interactive:true},async(tx,actor)=>{
      const binding=cursorBinding(keys.cursor,actor,'roles',{search,active,limit}),anchor=decodeCursor(keys.cursor,binding,cursor);
      const grants=tx('identity_role_actions as g').join('identity_actions as a','a.action_key','g.action_key').where('a.delivered',true).select('g.role_id').count('* as permission_count').groupBy('g.role_id').as('gc');
      const members=tx('identity_users').select('role_id').count('* as assigned_count').groupBy('role_id').as('uc');
      const query=limitRoleQuery(tx('identity_roles as r').leftJoin(grants,'gc.role_id','r.id').leftJoin(members,'uc.role_id','r.id').select('r.*','gc.permission_count','uc.assigned_count'),actor,'r');
      if(active!==undefined)query.where('r.active',active);
      if(search)query.whereRaw("r.name_key LIKE lower(?) ESCAPE '!'",[prefixPattern(search)]);
      if(anchor)query.whereRaw('(r.name_key,r.id) > (?,?::uuid)',anchor);
      const rows=await query.orderBy('r.name_key').orderBy('r.id').limit(limit+1) as Array<AdminRole&{permission_count:string|number|null;assigned_count:string|number|null}>,rootCount=(await allActions(tx)).length;
      const last=rows.length>limit?rows[limit-1]:undefined;
      return {items:rows.slice(0,limit).map(r=>roleSummary(r,r.protected?rootCount:Number(r.permission_count??0),Number(r.assigned_count??0))),nextCursor:last?encodeCursor(keys.cursor,binding,[last.name_key,last.id]):null};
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
        const label=a.module_key==='identity'?'Identity and access':a.module_key==='locations'?'Branch and warehouse access':a.module_key;
        if(!groups.has(label))groups.set(label,new Map());const features=groups.get(label)!;
        if(!features.has(a.feature_label))features.set(a.feature_label,[]);
        features.get(a.feature_label)!.push({key:a.action_key,label:a.label,kind:a.kind,assignable:actor.actions.includes(A.roleGrants)&&(actor.role.protected||(actor.actions.includes(a.action_key)&&!a.sensitive))});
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
      const [role]=await tx<AdminRole>('identity_roles').insert({id:target,name:x.name,name_key:tx.raw('lower(?)',[x.name]),description:x.description,active:true}).returning('*');
      await replaceGrants(tx,target,x.actionKeys,actor.user.id);
      const policy=await bumpPolicy(tx);
      await audit(tx,actor,A.roleCreate,'role',target,{name:x.name,description:x.description,permissions:selected.map(a=>a.label)},policy,x.requestKey,keys.operation);
      await completeOperation(tx,actor,A.roleCreate,x.requestKey,hash,'role',target,String(role.version));
      return roleDetail(tx,role,actor);
    });}catch(e){mapWriteError(e);}
  }
  async editRole(req:IdentityRequest,value:unknown,body:unknown){
    const target=id(value),x=roleEditInput(body),keys=requireAdminKeys(this.env),hash=changeDigest(keys.operation,A.roleEdit,target,x);
    try{return await this.auth.authorize(req.token,{mutation:true,exclusive:true,csrf:req.csrf,actions:[A.roleEdit]},async(tx,actor)=>{
      if(x.actionKeys!==undefined)requireActions(actor,A.roleGrants);
      const previous=await operationLookup(tx,actor,A.roleEdit,x.requestKey,hash);
      const role=await visibleRole(tx,actor,target);assertRoleMutable(actor.role.id,role);
      if(previous)return roleDetail(tx,role,actor);
      if(String(role.version)!==x.expectedVersion)throw stale();
      const existing=await roleGrants(tx,role),oldKeys=existing.map(a=>a.action_key).sort();
      const fields:Record<string,unknown>={},patch:Record<string,unknown>={};
      if(x.name!==undefined&&x.name!==role.name){patch.name=x.name;patch.name_key=tx.raw('lower(?)',[x.name]);fields.name={before:role.name,after:x.name};}
      if(x.description!==undefined&&x.description!==role.description){patch.description=x.description;fields.description={before:role.description,after:x.description};}
      if(x.actionKeys!==undefined){
        assertAssignmentRevision(String(role.assignment_revision),x.expectedAssignmentRevision!);
        const selected=await validateGrants(tx,actor,x.actionKeys);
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
    const target=id(value),x=roleStatusInput(body),keys=requireAdminKeys(this.env),hash=changeDigest(keys.operation,A.roleStatus,target,x);
    return this.auth.authorize(req.token,{mutation:true,exclusive:true,csrf:req.csrf,actions:[A.roleStatus,A.roleGrants]},async(tx,actor)=>{
      const previous=await operationLookup(tx,actor,A.roleStatus,x.requestKey,hash);
      const role=await visibleRole(tx,actor,target);assertRoleMutable(actor.role.id,role);
      if(previous)return roleDetail(tx,role,actor);
      const assignedCount=await countAssigned(tx,target);
      assertRoleStatus({active:role.active,protected:role.protected,version:String(role.version),assignmentRevision:String(role.assignment_revision),assignedCount},x);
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
    return this.auth.authorize(req.token,{interactive:true},(tx,actor)=>operationStatus(tx,actor,q.action as string,key));
  }
}
