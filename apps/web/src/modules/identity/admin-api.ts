import type {UserSummary,UserDetail,UserPage,RoleOption,RoleOptionPage,AuditPage,AuditSummary,UserCreate,UserEdit,UserStatus,OperationResult,RoleSummary,RoleDetail,RolePage,RoleCreate,RoleEdit,RoleStatus,ActionRegistry} from '@beaha/contracts';
import {requestJson,RequestFault} from '../../shared/api.ts';

export const permissions={
 userView:'identity.users.view',userCreate:'identity.users.create',userEdit:'identity.users.edit',userAssign:'identity.users.assign_role',userStatus:'identity.users.change_status',userHistory:'identity.users.history',
 roleView:'identity.roles.view',roleCreate:'identity.roles.create',roleEdit:'identity.roles.edit',roleGrants:'identity.roles.manage_grants',roleStatus:'identity.roles.change_status',roleHistory:'identity.roles.history',roleUsers:'identity.roles.assigned_users',
} as const;
export function record(v:unknown):Record<string,unknown>{if(!v||typeof v!=='object'||Array.isArray(v))return bad();return v as Record<string,unknown>;}
export function bad():never{throw new RequestFault(0,{code:'INVALID_RESPONSE',message:'The response could not be confirmed.'});}
export function string(v:unknown):string{if(typeof v!=='string')return bad();return v;}
export function boolean(v:unknown):boolean{if(typeof v!=='boolean')return bad();return v;}
export function number(v:unknown):number{if(typeof v!=='number'||!Number.isSafeInteger(v)||v<0)return bad();return v;}
export function array<T>(v:unknown,parse:(x:unknown)=>T):T[]{if(!Array.isArray(v))return bad();return v.map(parse);}
export function roleOption(v:unknown):RoleOption{const x=record(v);return {id:string(x.id),name:string(x.name),...(Object.hasOwn(x,'employeePortal')?{employeePortal:boolean(x.employeePortal)}:{})};}
function assignmentSummary(v:unknown){const x=record(v),allLocations=boolean(x.allLocations),branches=number(x.branches),warehouses=number(x.warehouses),firstBranch=x.firstBranch===null?null:string(x.firstBranch),firstWarehouse=x.firstWarehouse===null?null:string(x.firstWarehouse);if((branches===0)!==(firstBranch===null)||(warehouses===0)!==(firstWarehouse===null)||(allLocations&&(branches!==0||warehouses!==0)))return bad();return {allLocations,branches,warehouses,firstBranch,firstWarehouse};}
export function userSummary(v:unknown):UserSummary{const x=record(v);return {id:string(x.id),name:string(x.name),mobileDisplay:string(x.mobileDisplay),role:roleOption(x.role),active:boolean(x.active),version:string(x.version),protected:boolean(x.protected),...(Object.hasOwn(x,'roleActive')?{roleActive:boolean(x.roleActive)}:{}),...(Object.hasOwn(x,'createdAt')?{createdAt:string(x.createdAt)}:{}),...(Object.hasOwn(x,'locationSummary')?{locationSummary:assignmentSummary(x.locationSummary)}:{}),...(Object.hasOwn(x,'allowedActions')?{allowedActions:array(x.allowedActions,string)}:{})};}
export function userDetail(v:unknown):UserDetail{const x=record(v);return {...userSummary(x),roleActive:boolean(x.roleActive),allowedActions:array(x.allowedActions,string),createdAt:string(x.createdAt),updatedAt:string(x.updatedAt),...(Object.hasOwn(x,'employeePortal')?{employeePortal:boolean(x.employeePortal)}:{})};}
export function auditSummary(v:unknown):AuditSummary{const x=record(v);return {at:string(x.at),actorDisplay:string(x.actorDisplay),actionLabel:string(x.actionLabel),summary:string(x.summary)};}
export function page<T>(v:unknown,parse:(x:unknown)=>T):{items:T[];nextCursor:string|null}{const x=record(v);return {items:array(x.items,parse),nextCursor:x.nextCursor===null?null:string(x.nextCursor)};}
export function directoryPage<T>(v:unknown,parse:(x:unknown)=>T){const x=record(v),base=page(v,parse);if(!Object.hasOwn(x,'summary'))return base;const y=record(x.summary),total=number(y.total),active=number(y.active),inactive=number(y.inactive);if(active+inactive!==total)return bad();return {...base,summary:{total,active,inactive}};}
export function userPage(v:unknown):UserPage{const x=record(v);return {...directoryPage(v,userSummary),...(Object.hasOwn(x,'locationFiltersAvailable')?{locationFiltersAvailable:boolean(x.locationFiltersAvailable)}:{})};}
export function params(q:Record<string,string|number|boolean|undefined|null>){const out=new URLSearchParams();for(const [k,v] of Object.entries(q))if(v!==undefined&&v!==null&&v!=='')out.set(k,String(v));return out.size?'?'+out.toString():'';}
export function segment(v:string){if(!/^[0-9a-f-]{36}$/i.test(v))throw new RequestFault(404,{code:'NOT_FOUND',message:'This record is unavailable. Return to the list and refresh.'});return v;}
export async function read(path:string){return requestJson(path,{signal:AbortSignal.timeout(12000)});}
export async function write(path:string,method:'POST'|'PATCH'|'PUT',body:object,csrf:string){return requestJson(path,{method,body:JSON.stringify(body),headers:{'X-CSRF-Token':csrf},signal:AbortSignal.timeout(20000)});}
export const identityApi={
 async users(q:Record<string,string|number|boolean|undefined|null>):Promise<UserPage>{return userPage(await read('/identity/users'+params(q)));},
 async user(id:string):Promise<UserDetail>{return userDetail(await read('/identity/users/'+segment(id)));},
 async options(q:Record<string,string|number|boolean|undefined|null>):Promise<RoleOptionPage>{return page(await read('/identity/role-options'+params(q)),roleOption);},
 async createUser(body:UserCreate,csrf:string){return userDetail(await write('/identity/users','POST',body,csrf));},
 async editUser(id:string,body:UserEdit,csrf:string){return userDetail(await write('/identity/users/'+segment(id),'PATCH',body,csrf));},
 async userStatus(id:string,body:UserStatus,csrf:string){return userDetail(await write('/identity/users/'+segment(id)+'/status','POST',body,csrf));},
 async userHistory(id:string,cursor:string|null):Promise<AuditPage>{return page(await read('/identity/users/'+segment(id)+'/history'+params({cursor})),auditSummary);},
 async operation(key:string,action:string):Promise<OperationResult>{const x=record(await read('/identity/operations/'+segment(key)+params({action})));if(x.state!=='CONFIRMED')return bad();return {state:'CONFIRMED',resultRef:string(x.resultRef),resultVersion:string(x.resultVersion)};},
};

export function roleSummary(v:unknown):RoleSummary{const x=record(v);return {id:string(x.id),name:string(x.name),description:string(x.description),active:boolean(x.active),protected:boolean(x.protected),permissionCount:number(x.permissionCount),assignedCount:number(x.assignedCount),version:string(x.version),assignmentRevision:string(x.assignmentRevision),...(Object.hasOwn(x,'allowedActions')?{allowedActions:array(x.allowedActions,string)}:{}),...(Object.hasOwn(x,'canCopy')?{canCopy:boolean(x.canCopy)}:{})};}
export function roleDetail(v:unknown):RoleDetail{const x=record(v);return {...roleSummary(x),actionKeys:array(x.actionKeys,string),allowedActions:array(x.allowedActions,string),template:string(x.template)};}
export function actionRegistry(v:unknown):ActionRegistry{const x=record(v);return {groups:array(x.groups,g=>{const y=record(g);return {moduleLabel:string(y.moduleLabel),features:array(y.features,f=>{const z=record(f);return {label:string(z.label),actions:array(z.actions,a=>{const q=record(a);return {key:string(q.key),label:string(q.label),kind:string(q.kind),assignable:boolean(q.assignable)};})};})};})};}
export const roleApi={
 async roles(q:Record<string,string|number|boolean|undefined|null>):Promise<RolePage>{return directoryPage(await read('/identity/roles'+params(q)),roleSummary);},
 async role(id:string){return roleDetail(await read('/identity/roles/'+segment(id)));},
 async actions(){return actionRegistry(await read('/identity/actions'));},
 async createRole(body:RoleCreate,csrf:string){return roleDetail(await write('/identity/roles','POST',body,csrf));},
 async editRole(id:string,body:RoleEdit,csrf:string){return roleDetail(await write('/identity/roles/'+segment(id),'PATCH',body,csrf));},
 async status(id:string,body:RoleStatus,csrf:string){return roleDetail(await write('/identity/roles/'+segment(id)+'/status','POST',body,csrf));},
 async assignedUsers(id:string,cursor:string|null):Promise<UserPage>{return page(await read('/identity/roles/'+segment(id)+'/users'+params({cursor,limit:25})),userSummary);},
 async history(id:string,cursor:string|null):Promise<AuditPage>{return page(await read('/identity/roles/'+segment(id)+'/history'+params({cursor})),auditSummary);},
};
