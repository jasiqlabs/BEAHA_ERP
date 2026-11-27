import type {LocationView,LocationPage,LocationCreate,LocationPatch,RegistrationView,RegistrationPage,RegistrationCreate,RegistrationPatch,RegistrationLink,LocationOperationReceipt} from '@beaha/contracts';
import {record,string,boolean,array,page,params,segment,read,write,bad} from '../identity/admin-api.ts';
export const L={view:'locations.view',create:'locations.create',edit:'locations.edit',registrationView:'locations.registration.view',registrationManage:'locations.registration.manage',assign:'locations.assign_scope',context:'locations.context',status:'locations.change_status',history:'locations.history'} as const;
const nullable=(v:unknown)=>v===null?null:string(v);
function locationView(v:unknown):LocationView{
 const x=record(v);if(x.type!=='BRANCH'&&x.type!=='WAREHOUSE')return bad();
 return {id:string(x.id),type:x.type,name:string(x.name),address:nullable(x.address),active:boolean(x.active),version:string(x.version),allowedActions:array(x.allowedActions,string),...(Object.hasOwn(x,'registrationId')?{registrationId:nullable(x.registrationId)}:{})};
}
function registrationView(v:unknown):RegistrationView{const x=record(v);return {id:string(x.id),gstin:nullable(x.gstin),legalName:string(x.legalName),registeredAddress:string(x.registeredAddress),stateCode:string(x.stateCode),active:boolean(x.active),version:string(x.version)};}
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
 async operation(key:string,action:string):Promise<LocationOperationReceipt>{const x=record(await read('/locations/operations/'+segment(key)+params({action})));if(x.state!=='CONFIRMED')return bad();return {state:'CONFIRMED',resultRef:string(x.resultRef),resultVersion:string(x.resultVersion)};}
};
