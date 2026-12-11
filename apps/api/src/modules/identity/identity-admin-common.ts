import {randomUUID} from 'node:crypto';
import type {Knex} from 'knex';
import {ApiFault} from '../../platform/http-fault.ts';
import {digest,secret} from './otp-policy.ts';
import {A,absent,assertCeiling,assertSamePayload,denied,inactiveRole,payloadDigest,requireActions} from './identity-admin-policy.ts';
import type {AuthorizedIdentity} from './auth-service.ts';

export type Tx=Knex.Transaction;
export type AdminRole={id:string;name:string;name_key:string;description:string;active:boolean;protected:boolean;template_key:string|null;version:string;auth_epoch:string;assignment_revision:string;created_at:Date;updated_at:Date};
export type AdminUser={id:string;display_name:string;mobile_e164:string;role_id:string;active:boolean;security_version:string;version:string;created_at:Date;updated_at:Date};
export type Operation={actor_id:string;action_key:string;request_key:string;payload_digest:Buffer;result_ref:string;result_version:string;result_kind:'user'|'role';completed_at:Date};
type ActionRow={action_key:string;label:string;kind:string;sensitive:boolean;feature_label:string;module_key:string;scope_kind:string;delivered?:boolean};
export function requireAdminKeys(env:Readonly<Record<string,string|undefined>>){
  const cursor=secret(env.IDENTITY_CURSOR_HMAC_KEY),operation=secret(env.IDENTITY_OPERATION_HMAC_KEY);
  if(!cursor||!operation||cursor.equals(operation))throw new ApiFault(503,{code:'ADMIN_UNAVAILABLE',message:'Administration is temporarily unavailable. Please contact your administrator.'});
  return {cursor,operation};
}
export async function allActions(tx:Tx):Promise<ActionRow[]>{
  return tx<ActionRow>('identity_actions').where({delivered:true}).orderBy('action_key');
}
export async function roleGrants(tx:Tx,role:AdminRole):Promise<ActionRow[]>{
  if(role.protected)return allActions(tx);
  return tx('identity_actions as a').join('identity_role_actions as g','g.action_key','a.action_key').where({'g.role_id':role.id,'a.delivered':true}).select('a.action_key','a.label','a.kind','a.sensitive','a.feature_label','a.module_key','a.scope_kind').orderBy('a.action_key');
}
export function limitRoleQuery(q:Knex.QueryBuilder,actor:AuthorizedIdentity,alias:string,assign=false){
  if(alias!=='r')throw new Error('Invalid internal role query alias');
  if(assign)q.where(alias+'.protected',false).where(alias+'.active',true);
  if(actor.role.protected)return q;
  q.where(alias+'.protected',false).whereNotExists(function(){
    this.select('ceiling.action_key').from('identity_role_actions as ceiling').join('identity_actions as ca','ca.action_key','ceiling.action_key').whereRaw('ceiling.role_id = '+alias+'.id').where('ca.delivered',true).where(function(){
      this.whereNotIn('ceiling.action_key',[...actor.actions]);if(assign)this.orWhere('ca.sensitive',true);
    });
  });
  return q;
}
export async function visibleRole(tx:Tx,actor:AuthorizedIdentity,id:string):Promise<AdminRole>{
  const row=await limitRoleQuery(tx<AdminRole>('identity_roles as r').select('r.*').where('r.id',id),actor,'r').first() as AdminRole|undefined;
  if(!row)throw absent();return row;
}
export async function eligibleRole(tx:Tx,actor:AuthorizedIdentity,id:string):Promise<AdminRole>{
  const role=await tx<AdminRole>('identity_roles').where({id}).first();
  if(!role||role.protected)throw denied();
  if(!role.active)throw new ApiFault(409,{code:'ROLE_INACTIVE',field:'roleId',message:'Select an active role before saving this user.'});
  const keys=await roleGrants(tx,role);assertCeiling(actor,keys.map(k=>k.action_key),keys.filter(k=>k.sensitive).map(k=>k.action_key));
  return role;
}
export async function visibleUser(tx:Tx,actor:AuthorizedIdentity,id:string):Promise<{user:AdminUser;role:AdminRole}>{
  const u=await tx<AdminUser>('identity_users').where({id}).first();
  if(!u)throw absent();
  const role=await visibleRole(tx,actor,u.role_id);
  return {user:u,role};
}
export async function operationLookup(tx:Tx,actor:AuthorizedIdentity,action:string,requestKey:string,hash:Buffer,beforeDigest?:()=>Promise<void>):Promise<Operation|undefined>{
  const result=await tx<Operation>('identity_operations').where({actor_id:actor.user.id,action_key:action,request_key:requestKey}).first();
  if(result){await beforeDigest?.();assertSamePayload(result.payload_digest,hash);}
  return result;
}
export async function completeOperation(tx:Tx,actor:AuthorizedIdentity,action:string,requestKey:string,hash:Buffer,kind:'user'|'role',ref:string,version:string){
  await tx('identity_operations').insert({actor_id:actor.user.id,action_key:action,request_key:requestKey,payload_digest:hash,result_kind:kind,result_ref:ref,result_version:version});
}
export async function bumpPolicy(tx:Tx):Promise<string>{
  const rows=await tx('identity_security_guard').where({id:1}).increment('policy_version',1).returning('policy_version');
  if(rows.length!==1)throw new Error('Identity policy update failed');return String(rows[0].policy_version);
}
export async function audit(tx:Tx,actor:AuthorizedIdentity,event:string,kind:'user'|'role',target:string,fields:Record<string,unknown>,policyVersion:string,requestKey:string,key:Buffer){
  await tx('identity_audit').insert({id:randomUUID(),actor_id:actor.user.id,event_key:event,target_kind:kind,target_id:target,changed_fields:JSON.stringify(fields),policy_version:policyVersion,correlation_digest:digest(key,'audit-correlation',randomUUID()).toString('hex'),operation_key:requestKey});
}
export function changeDigest(key:Buffer,action:string,target:string|null,body:Record<string,unknown>){
  const {requestKey:_key,...payload}=body;return payloadDigest(key,action,target,payload);
}
export async function operationStatus(tx:Tx,actor:AuthorizedIdentity,action:string,key:string){
  const policies:Record<string,readonly string[]>={
    [A.userCreate]:[A.userCreate,A.userAssign],[A.userEdit]:[A.userEdit],[A.userStatus]:[A.userStatus],
    [A.roleCreate]:[A.roleCreate,A.roleGrants],[A.roleEdit]:[A.roleEdit],[A.roleStatus]:[A.roleStatus,A.roleGrants],
  };
  if(!Object.hasOwn(policies,action))throw absent();
  requireActions(actor,...policies[action]);
  const op=await tx<Operation>('identity_operations').where({actor_id:actor.user.id,action_key:action,request_key:key}).first();
  if(!op)throw absent();
  if(action===A.userEdit||action===A.roleEdit){
    const field=action===A.userEdit?'role':'permissions';
    const row=await tx('identity_audit').where({actor_id:actor.user.id,event_key:action,operation_key:key,target_id:op.result_ref}).whereRaw('jsonb_exists(changed_fields, ?)',[field]).first('id');
    if(row)requireActions(actor,action===A.userEdit?A.userAssign:A.roleGrants);
  }
  if(op.result_kind==='user')await visibleUser(tx,actor,op.result_ref);else await visibleRole(tx,actor,op.result_ref);
  return {state:'CONFIRMED' as const,resultRef:op.result_ref,resultVersion:String(op.result_version)};
}
export function mapWriteError(e:unknown):never{
  if(e&&typeof e==='object'&&'code'in e&&e.code==='23505'&&'constraint'in e){
    if(e.constraint==='identity_users_mobile_e164_key')throw new ApiFault(409,{code:'DUPLICATE_MOBILE',field:'mobile',message:'This mobile number is already assigned. Check the existing user.'});
    if(e.constraint==='identity_roles_name_key_key')throw new ApiFault(409,{code:'DUPLICATE_ROLE',field:'name',message:'This role name is already in use. Choose a different name.'});
  }
  throw e;
}
const auditLabels:Record<string,string>={
  'identity.bootstrap':'Initial administrator setup','identity.users.create':'User created','identity.users.edit':'User updated','identity.users.change_status':'Account status changed',
  'identity.roles.create':'Role created','identity.roles.edit':'Role updated','identity.roles.change_status':'Role status changed',
};
const fieldLabels:Record<string,string>={name:'Name',mobile:'Mobile number',role:'Role',active:'Status',description:'Description',permissions:'Permissions'};
function safeValue(v:unknown):string|undefined{
  if(typeof v==='boolean')return v?'Active':'Inactive';
  if(typeof v==='string')return v.slice(0,500);
  if(Array.isArray(v)&&v.length<=500&&v.every(x=>typeof x==='string'))return v.length?v.join(', ').slice(0,5000):'None';
}
function auditSummary(fields:unknown):string{
  if(!fields||typeof fields!=='object'||Array.isArray(fields))return 'Account access information changed.';
  const parts:string[]=[];
  for(const [key,label] of Object.entries(fieldLabels)){
    if(!Object.hasOwn(fields,key))continue;const x=(fields as Record<string,unknown>)[key];
    if(x&&typeof x==='object'&&!Array.isArray(x)&&'before'in x&&'after'in x){
      const a=safeValue(x.before),b=safeValue(x.after);if(a!==undefined&&b!==undefined)parts.push(label+': '+a+' → '+b);
    }else{const s=safeValue(x);if(s!==undefined)parts.push(label+': '+s);}
  }
  return parts.length?parts.join(' · '):'Account access information changed.';
}
export async function historyRows(tx:Tx,kind:'user'|'role',target:string,limit:number,anchor?:[string,string]){
  const q=tx('identity_audit as a').leftJoin('identity_users as u','u.id','a.actor_id').where({'a.target_kind':kind,'a.target_id':target}).select('a.id','a.occurred_at','a.event_key','a.changed_fields','u.display_name',tx.raw('a.occurred_at::text AS sort_at'));
  if(anchor)q.whereRaw('(a.occurred_at,a.id) < (?::timestamptz,?::uuid)',anchor);
  const rows=await q.orderBy('a.occurred_at','desc').orderBy('a.id','desc').limit(limit+1);
  const items=rows.slice(0,limit).map(row=>({at:new Date(row.occurred_at).toISOString(),actorDisplay:row.display_name??'Authorized operator',actionLabel:auditLabels[row.event_key]??'Access information changed',summary:auditSummary(row.changed_fields)}));
  const last=rows.length>limit?rows[limit-1]:undefined;
  return {items,anchor:last?[last.sort_at,last.id] as [string,string]:undefined};
}

/** Same scope-target predicate for a user and role already loaded by visibleUser in this transaction. */
export async function assertVisibleScopeTarget(tx:Tx,actor:AuthorizedIdentity,user:AdminUser,role:AdminRole,grants?:ActionRow[]){
  requireActions(actor,'identity.users.view','locations.assign_scope');
  if(role.protected||user.id===actor.user.id)throw denied();
  if(!user.active||!role.active)throw inactiveRole();
  if(!actor.role.protected){const keys=grants??await roleGrants(tx,role);assertCeiling(actor,keys.map(g=>g.action_key),keys.filter(g=>g.sensitive).map(g=>g.action_key));}
}
