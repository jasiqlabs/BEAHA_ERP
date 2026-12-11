import type {LocationView,LocationPage,LocationCreate,LocationPatch,RegistrationView,RegistrationPage,RegistrationCreate,RegistrationPatch,RegistrationLink,LocationOperationReceipt,GrantView,GrantInput,GrantResult,LocationContext,LocationOption,GrantOption,LocationStatus,LocationHistoryPage,LocationAssociationOption,LocationAssociationPage,LocationAssociationInput} from '@beaha/contracts';
import {record,string,boolean,array,page,directoryPage,params,segment,read,write,bad,auditSummary} from '../identity/admin-api.ts';
export const L={view:'locations.view',create:'locations.create',edit:'locations.edit',registrationView:'locations.registration.view',registrationManage:'locations.registration.manage',assign:'locations.assign_scope',context:'locations.context',status:'locations.change_status',history:'locations.history',associationManage:'locations.associations.manage'} as const;
const nullable=(v:unknown)=>v===null?null:string(v);
function locationView(v:unknown):LocationView{
 const x=record(v);if(x.type!=='BRANCH'&&x.type!=='WAREHOUSE')return bad();
 return {id:string(x.id),type:x.type,name:string(x.name),address:nullable(x.address),active:boolean(x.active),version:string(x.version),allowedActions:array(x.allowedActions,string),...(Object.hasOwn(x,'registrationId')?{registrationId:nullable(x.registrationId)}:{})};
}
function registrationView(v:unknown):RegistrationView{const x=record(v);return {id:string(x.id),gstin:nullable(x.gstin),legalName:string(x.legalName),registeredAddress:string(x.registeredAddress),stateCode:string(x.stateCode),active:boolean(x.active),version:string(x.version),...(Object.hasOwn(x,'allowedActions')?{allowedActions:array(x.allowedActions,string)}:{})};}
function option(v:unknown):LocationOption{const x=record(v);if(x.type!=='BRANCH'&&x.type!=='WAREHOUSE')return bad();return {id:string(x.id),name:string(x.name),type:x.type,active:boolean(x.active)};}
function associationOption(v:unknown):LocationAssociationOption{const x=record(v),version=string(x.version);if(!/^[1-9][0-9]{0,18}$/.test(version)||BigInt(version)>9223372036854775807n)return bad();return {...option(v),version};}
export function canManageAssociations(row:Pick<LocationView,'allowedActions'>,actions:readonly string[]):boolean{return [L.view,L.edit,L.associationManage].every(a=>row.allowedActions.includes(a)&&actions.includes(a));}
function grantOption(v:unknown):GrantOption{const x=record(v);return {...option(v),assigned:boolean(x.assigned)};}
function grouped<T extends LocationOption>(branches:T[],warehouses:T[]){const all=[...branches,...warehouses];if(branches.some(x=>x.type!=='BRANCH')||warehouses.some(x=>x.type!=='WAREHOUSE')||new Set(all.map(x=>x.id)).size!==all.length||all.length>1000)return bad();return all;}
/** A denied or removed record must not remain displayed in a scope-bound form. */
export function scopeUnavailable(error:{code?:string;status?:number}|null):boolean{return !!error&&(error.code==='ACCESS_DENIED'||error.code==='NOT_FOUND'||error.code==='GRANT_EXCEEDS_ACCESS'||error.code==='ROLE_INACTIVE');}
/** A stale review must be refreshed before any new assignment confirmation. */
export function assignmentNeedsRefresh(error:{code?:string}|null):boolean{return error?.code==='STALE_RECORD';}
/** Never display or confirm an options response from a different current policy. */
export function contextMatchesPolicy(context:{policyVersion:string},current:string):boolean{return context.policyVersion===current;}
type Query=Record<string,string|number|boolean|undefined|null>;
export const locationApi={
 async list(q:Query):Promise<LocationPage>{return directoryPage(await read('/locations'+params(q)),locationView);},
 async detail(id:string){return locationView(await read('/locations/'+segment(id)));},
 async associations(id:string,type:LocationView['type'],cursor:string|null):Promise<LocationAssociationPage>{const result=page(await read('/locations/'+segment(id)+'/associations'+params({cursor})),associationOption);if(result.items.some(x=>x.type===type||x.id===id)||new Set(result.items.map(x=>x.id)).size!==result.items.length)return bad();return result;},
 async setAssociation(id:string,otherId:string,body:LocationAssociationInput,csrf:string):Promise<LocationView>{const result=locationView(await write('/locations/'+segment(id)+'/associations/'+segment(otherId),'PUT',body,csrf));if(result.id!==id)return bad();return result;},
 async create(body:LocationCreate,csrf:string){return locationView(await write('/locations','POST',body,csrf));},
 async edit(id:string,body:LocationPatch,csrf:string){return locationView(await write('/locations/'+segment(id),'PATCH',body,csrf));},
 async registrations(q:Query):Promise<RegistrationPage>{return directoryPage(await read('/locations/registrations'+params(q)),registrationView);},
 async registration(id:string){return registrationView(await read('/locations/registrations/'+segment(id)));},
 async createRegistration(body:RegistrationCreate,csrf:string){return registrationView(await write('/locations/registrations','POST',body,csrf));},
 async editRegistration(id:string,body:RegistrationPatch,csrf:string){return registrationView(await write('/locations/registrations/'+segment(id),'PATCH',body,csrf));},
 async link(id:string,body:RegistrationLink,csrf:string){return locationView(await write('/locations/'+segment(id)+'/registration','PUT',body,csrf));},
 async grants(userId:string):Promise<GrantView>{const x=record(await read('/users/'+segment(userId)+'/locations'));const branches=array(x.branches,grantOption),warehouses=array(x.warehouses,grantOption);if(grouped(branches,warehouses).some(row=>!row.active&&!row.assigned))return bad();return {userId:string(x.userId),userName:string(x.userName),revision:string(x.revision),manageableFingerprint:string(x.manageableFingerprint),branches,warehouses};},
 async saveGrants(userId:string,body:GrantInput,csrf:string):Promise<GrantResult>{const x=record(await write('/users/'+segment(userId)+'/locations','PUT',body,csrf));return {userId:string(x.userId),revision:string(x.revision)};},
 async context(locationId?:string):Promise<LocationContext>{const x=record(await read('/context/options'+params({locationId})));const branches=array(x.branches,option),warehouses=array(x.warehouses,option),all=grouped(branches,warehouses),activeSelection=nullable(x.activeSelection),fixed=boolean(x.fixed);if(all.some(row=>!row.active)||fixed!==(all.length===1)||(fixed&&activeSelection!==all[0].id)||(activeSelection!==null&&!all.some(row=>row.id===activeSelection))||(locationId!==undefined&&activeSelection!==locationId))return bad();return {branches,warehouses,policyVersion:string(x.policyVersion),scopeRevision:string(x.scopeRevision),activeSelection,fixed};},
 async status(id:string,body:LocationStatus,csrf:string){return locationView(await write('/locations/'+segment(id)+'/status','POST',body,csrf));},
 async history(id:string,cursor:string|null):Promise<LocationHistoryPage>{return page(await read('/locations/'+segment(id)+'/history'+params({cursor})),auditSummary);},
 async operation(key:string,action:string):Promise<LocationOperationReceipt>{const x=record(await read('/locations/operations/'+segment(key)+params({action})));if(x.state!=='CONFIRMED')return bad();return {state:'CONFIRMED',resultRef:string(x.resultRef),resultVersion:string(x.resultVersion)};}
};
