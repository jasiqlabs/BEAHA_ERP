import {randomUUID} from 'node:crypto';
import {IdentityAuthService} from './auth-service.ts';
import type {AuthorizedIdentity} from './auth-service.ts';
import {A,absent,assertCeiling,bool,createInput,cursorBinding,decodeCursor,denied,editInput,encodeCursor,id,inactiveRole,invalid,maskMobile,mobilePrefix,nextVersion,objectFields,pageInput,prefixPattern,protectedAccount,queryActive,requireActions,searchText,stale,userStatusInput,assertUserStatus} from './identity-admin-policy.ts';
import {audit,bumpPolicy,changeDigest,completeOperation,eligibleRole,historyRows,limitRoleQuery,mapWriteError,operationLookup,operationStatus,requireAdminKeys,roleGrants,visibleUser} from './identity-admin-common.ts';
import type {AdminRole,AdminUser,Tx} from './identity-admin-common.ts';

export type IdentityRequest={token:unknown;csrf?:unknown};
function summary(u:AdminUser,r:AdminRole,full=false){return {id:u.id,name:u.display_name,mobileDisplay:full?u.mobile_e164:maskMobile(u.mobile_e164),role:{id:r.id,name:r.name},active:u.active,version:String(u.version),protected:r.protected};}
function detail(u:AdminUser,r:AdminRole,actor:AuthorizedIdentity){
  const allow=[A.userView,A.userHistory,A.userEdit,A.userAssign,A.userStatus].filter(k=>actor.actions.includes(k)&&(!r.protected||k===A.userView||k===A.userHistory||(actor.role.protected&&actor.user.id===u.id&&k===A.userEdit)));
  if(!actor.role.protected&&actor.user.id===u.id){const i=allow.indexOf(A.userAssign);if(i>=0)allow.splice(i,1);}
  return {...summary(u,r,true),roleActive:r.active,allowedActions:allow,createdAt:new Date(u.created_at).toISOString(),updatedAt:new Date(u.updated_at).toISOString()};
}
export class IdentityAdminService{
  constructor(private readonly auth:IdentityAuthService,private readonly env:Readonly<Record<string,string|undefined>>){}
  async users(req:IdentityRequest,input:unknown){
    const {q,limit,cursor}=pageInput(input,['search','roleId','active']),search=searchText(q.search),roleId=q.roleId===undefined?undefined:id(q.roleId,'roleId'),active=queryActive(q.active),keys=requireAdminKeys(this.env);
    return this.auth.authorize(req.token,{actions:[A.userView],interactive:true},async(tx,actor)=>{
      const binding=cursorBinding(keys.cursor,actor,'users',{search,roleId,active,limit}),anchor=decodeCursor(keys.cursor,binding,cursor);
      const query=limitRoleQuery(tx('identity_users as u').join('identity_roles as r','r.id','u.role_id').select('u.*','r.name as role_name','r.protected as role_protected'),actor,'r');
      if(roleId)query.where('u.role_id',roleId);if(active!==undefined)query.where('u.active',active);
      if(search){const mobile=mobilePrefix(search);query.where(function(){this.whereRaw("lower(u.display_name) LIKE lower(?) ESCAPE '!'",[prefixPattern(search)]);if(mobile)this.orWhere('u.mobile_e164','like',mobile+'%');});}
      if(anchor)query.whereRaw('(u.display_name,u.id) > (?,?::uuid)',anchor);
      const rows=await query.orderBy('u.display_name').orderBy('u.id').limit(limit+1);
      const items=rows.slice(0,limit).map(row=>({id:row.id,name:row.display_name,mobileDisplay:maskMobile(row.mobile_e164),role:{id:row.role_id,name:row.role_name},active:row.active,version:String(row.version),protected:row.role_protected}));
      const last=rows.length>limit?rows[limit-1]:undefined;
      return {items,nextCursor:last?encodeCursor(keys.cursor,binding,[last.display_name,last.id]):null};
    });
  }
  async user(req:IdentityRequest,value:unknown){
    const target=id(value);
    return this.auth.authorize(req.token,{actions:[A.userView],interactive:true},async(tx,actor)=>{const {user,role}=await visibleUser(tx,actor,target);return detail(user,role,actor);});
  }
  async options(req:IdentityRequest,input:unknown){
    const {q,limit,cursor}=pageInput(input,['search']),search=searchText(q.search),keys=requireAdminKeys(this.env);
    return this.auth.authorize(req.token,{actions:[A.userAssign],interactive:true},async(tx,actor)=>{
      if(!actor.actions.includes(A.userCreate)&&!actor.actions.includes(A.userEdit))throw denied();
      const binding=cursorBinding(keys.cursor,actor,'role-options',{search,limit}),anchor=decodeCursor(keys.cursor,binding,cursor);
      const query=limitRoleQuery(tx('identity_roles as r').select('r.id','r.name','r.name_key'),actor,'r',true);
      if(search)query.whereRaw("r.name_key LIKE lower(?) ESCAPE '!'",[prefixPattern(search)]);
      if(anchor)query.whereRaw('(r.name_key,r.id) > (?,?::uuid)',anchor);
      const rows=await query.orderBy('r.name_key').orderBy('r.id').limit(limit+1);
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
  async operation(req:IdentityRequest,value:unknown,input:unknown){
    const key=id(value,'requestKey'),q=objectFields(input,['action']);
    if(typeof q.action!=='string')throw absent();
    return this.auth.authorize(req.token,{interactive:true},(tx,actor)=>operationStatus(tx,actor,q.action as string,key));
  }
}
