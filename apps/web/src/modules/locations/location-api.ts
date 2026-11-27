import type {LocationView,LocationPage,LocationCreate,LocationPatch,RegistrationView,RegistrationPage,RegistrationCreate,RegistrationPatch,RegistrationLink,LocationOperationReceipt,GrantView,GrantInput,GrantResult,LocationContext,LocationOption,GrantOption,LocationStatus,LocationHistoryPage} from '@beaha/contracts';
import {record,string,boolean,array,page,params,segment,read,write,bad,auditSummary} from '../identity/admin-api.ts';
export const L={view:'locations.view',create:'locations.create',edit:'locations.edit',registrationView:'locations.registration.view',registrationManage:'locations.registration.manage',assign:'locations.assign_scope',context:'locations.context',status:'locations.change_status',history:'locations.history'} as const;
const nullable=(v:unknown)=>v===null?null:string(v);
function locationView(v:unknown):LocationView{
 const x=record(v);if(x.type!=='BRANCH'&&x.type!=='WAREHOUSE')return bad();
 return {id:string(x.id),type:x.type,name:string(x.name),address:nullable(x.address),active:boolean(x.active),version:string(x.version),allowedActions:array(x.allowedActions,string),...(Object.hasOwn(x,'registrationId')?{registrationId:nullable(x.registrationId)}:{})};
}
function registrationView(v:unknown):RegistrationView{const x=record(v);return {id:string(x.id),gstin:nullable(x.gstin),legalName:string(x.legalName),registeredAddress:string(x.registeredAddress),stateCode:string(x.stateCode),active:boolean(x.active),version:string(x.version),...(Object.hasOwn(x,'allowedActions')?{allowedActions:array(x.allowedActions,string)}:{})};}
function option(v:unknown):LocationOption{const x=record(v);if(x.type!=='BRANCH'&&x.type!=='WAREHOUSE')return bad();return {id:string(x.id),name:string(x.name),type:x.type,active:boolean(x.active)};}
function grantOption(v:unknown):GrantOption{const x=record(v);return {...option(v),assigned:boolean(x.assigned)};}
type Query=Record<string,string|number|boolean|undefined|null>;
export const locationApi={
 async list(q:Query):Promise<LocationPage>{return page(await read('/locations'+params(q)),locationView);},
 async detail(id:string){return locationView(await read('/locations/'+segment(id)));},
 async create(body:LocationCreate,csrf:string){return locationView(await write('/locations','POST',body,csrf));},
 async edit(id:string,body:LocationPatch,csrf:string){return locationView(await write('/locations/'+segment(id),'PATCH',body,csrf));},
 async registrations(q:Query):Promise<RegistrationPage>{return page(await read('/locations/registrations'+params(q)),registrationView);},
 async registration(id:string){return registrationView(await read('/locations/registrations/'+segment(id)));},
 async createRegistration(body:RegistrationCreate,csrf:string){return registrationView(await write('/locations/registrations','POST',body,csrf));},
 async editRegistration(id:string,body:RegistrationPatch,csrf:string){return registrationView(await write('/locations/registrations/'+segment(id),'PATCH',body,csrf));},
 async link(id:string,body:RegistrationLink,csrf:string){return locationView(await write('/locations/'+segment(id)+'/registration','PUT',body,csrf));},
 async grants(userId:string):Promise<GrantView>{const x=record(await read('/users/'+segment(userId)+'/locations'));return {userId:string(x.userId),userName:string(x.userName),revision:string(x.revision),manageableFingerprint:string(x.manageableFingerprint),branches:array(x.branches,grantOption),warehouses:array(x.warehouses,grantOption)};},
 async saveGrants(userId:string,body:GrantInput,csrf:string):Promise<GrantResult>{const x=record(await write('/users/'+segment(userId)+'/locations','PUT',body,csrf));return {userId:string(x.userId),revision:string(x.revision)};},
 async context(locationId?:string):Promise<LocationContext>{const x=record(await read('/context/options'+params({locationId})));return {branches:array(x.branches,option),warehouses:array(x.warehouses,option),policyVersion:string(x.policyVersion),scopeRevision:string(x.scopeRevision),activeSelection:nullable(x.activeSelection),fixed:boolean(x.fixed)};},
 async status(id:string,body:LocationStatus,csrf:string){return locationView(await write('/locations/'+segment(id)+'/status','POST',body,csrf));},
 async history(id:string,cursor:string|null):Promise<LocationHistoryPage>{return page(await read('/locations/'+segment(id)+'/history'+params({cursor})),auditSummary);},
 async operation(key:string,action:string):Promise<LocationOperationReceipt>{const x=record(await read('/locations/operations/'+segment(key)+params({action})));if(x.state!=='CONFIRMED')return bad();return {state:'CONFIRMED',resultRef:string(x.resultRef),resultVersion:string(x.resultVersion)};}
};
