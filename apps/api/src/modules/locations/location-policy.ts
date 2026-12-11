import type {Knex} from 'knex';
import type {AuthorizedIdentity,Tx} from '../identity/public.ts';
import {absent,denied,requireActions} from '../identity/public.ts';
export const L=Object.freeze({view:'locations.view',create:'locations.create',edit:'locations.edit',registrationView:'locations.registration.view',registrationManage:'locations.registration.manage',assign:'locations.assign_scope',context:'locations.context',status:'locations.change_status',history:'locations.history',associationManage:'locations.associations.manage'});
export type LocationRow={id:string;type:'BRANCH'|'WAREHOUSE';name:string;name_key:string;address:string|null;registration_id:string|null;active:boolean;version:string;created_at:Date;updated_at:Date};
export type RegistrationRow={id:string;gstin:string|null;legal_name:string;registered_address:string;state_code:string;active:boolean;version:string};
export function limitLocations(q:Knex.QueryBuilder,tx:Tx,actor:AuthorizedIdentity){
 if(!actor.role.protected)q.whereIn('l.id',tx('locations_user_grant').select('location_id').where({user_id:actor.user.id}));return q;
}
export async function scopedLocation(tx:Tx,actor:AuthorizedIdentity,id:string):Promise<LocationRow>{
 const row=await limitLocations(tx<LocationRow>('locations_location as l').where('l.id',id).select('l.*'),tx,actor).first() as LocationRow|undefined;
 if(!row)throw absent();return row;
}
export function limitRegistrations(q:Knex.QueryBuilder,tx:Tx,actor:AuthorizedIdentity){
 if(actor.role.protected)return q;
 const linked=tx('locations_location as l').join('locations_user_grant as g','g.location_id','l.id').select(tx.raw('1')).whereRaw('l.registration_id = r.id').where('g.user_id',actor.user.id);
 const anyLink=tx('locations_location as l').select(tx.raw('1')).whereRaw('l.registration_id = r.id');
 const created=tx('locations_audit as a').select(tx.raw('1')).whereRaw('a.target_ref = r.id').where({'a.actor_id':actor.user.id,'a.target_kind':'REGISTRATION','a.action_key':L.registrationManage}).whereRaw("a.safe_changes->>'event' = 'created'");
 return q.where(function(){if(actor.actions.includes(L.registrationView))this.whereExists(linked);else this.whereRaw('false');if(actor.actions.includes(L.registrationManage))this.orWhere(function(){this.whereNotExists(anyLink).whereExists(created);});});
}
export async function visibleRegistration(tx:Tx,actor:AuthorizedIdentity,id:string):Promise<RegistrationRow>{
 const row=await limitRegistrations(tx<RegistrationRow>('locations_registration as r').where('r.id',id).select('r.*'),tx,actor).first() as RegistrationRow|undefined;
 if(!row)throw absent();return row;
}
export async function registrationManageContext(tx:Tx,actor:AuthorizedIdentity,id:string):Promise<string[]>{
 requireActions(actor,L.registrationManage);const row=await visibleRegistration(tx,actor,id);
 return registrationManageContextForVisible(tx,actor,row);
}
/** Caller has already performed visibleRegistration in the same authorization transaction. */
export async function registrationManageContextForVisible(tx:Tx,actor:AuthorizedIdentity,row:RegistrationRow):Promise<string[]>{
 requireActions(actor,L.registrationManage);const id=row.id;
 const linked=await tx('locations_location').where({registration_id:id}).orderBy('id').limit(1001).pluck('id') as string[];
 if(linked.length>1000)throw denied();
 if(!actor.role.protected){if(!linked.length)return currentGrantContext(tx,actor);const granted=await tx('locations_user_grant').where({user_id:actor.user.id}).whereIn('location_id',linked).pluck('location_id') as string[];if(granted.length!==linked.length)throw denied();}
 return linked;
}
export async function currentGrantContext(tx:Tx,actor:AuthorizedIdentity):Promise<string[]>{
 if(actor.role.protected)return [];
 const rows=await tx('locations_user_grant').where({user_id:actor.user.id}).orderBy('location_id').limit(1001).pluck('location_id') as string[];
 if(!rows.length||rows.length>1000)throw denied();return rows;
}
export function locationView(row:LocationRow,actor:AuthorizedIdentity,accessible=true){
 const allowedActions=accessible?[L.view,L.edit,L.status,L.history,L.registrationManage,L.associationManage].filter(k=>actor.actions.includes(k)&&(k===L.view||actor.actions.includes(L.view))&&((k!==L.registrationManage&&k!==L.associationManage)||actor.actions.includes(L.edit))):[];
 return {id:row.id,type:row.type,name:row.name,address:row.address,active:row.active,version:String(row.version),allowedActions,...(accessible&&actor.actions.includes(L.registrationView)?{registrationId:row.registration_id}:{})};
}
export function registrationView(row:RegistrationRow){
 return {id:row.id,gstin:row.gstin,legalName:row.legal_name,registeredAddress:row.registered_address,stateCode:row.state_code,active:row.active,version:String(row.version)};
}
export type ScopeMode='ACTIVE_WRITE'|'CURRENT_READ'|'HISTORICAL_READ';
/** Only for callers holding the identity authorization guard in this transaction. */
export async function resolveScope(actor:AuthorizedIdentity,action:string,locationId:string,mode:ScopeMode,tx:Tx){
 requireActions(actor,action);
 const row=await scopedLocation(tx,actor,locationId);
 if(mode!=='HISTORICAL_READ'&&!row.active)throw denied();
 const reg=row.registration_id?await tx<RegistrationRow>('locations_registration').where({id:row.registration_id}).first():undefined;
 return {id:row.id,type:row.type,name:row.name,active:row.active,registration:reg&&reg.active?{id:reg.id,version:String(reg.version)}:null};
}
