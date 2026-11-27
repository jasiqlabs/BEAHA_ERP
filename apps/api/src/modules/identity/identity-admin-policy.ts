import {ApiFault} from '../../platform/http-fault.ts';
import {digest,openReference,sealReference,equal,normalizeMobile} from './otp-policy.ts';
import type {AuthorizedIdentity} from './auth-service.ts';
import type {PortalBinding} from './employee-portal-contract.ts';

export const A=Object.freeze({
  userView:'identity.users.view',userCreate:'identity.users.create',userEdit:'identity.users.edit',
  userAssign:'identity.users.assign_role',userStatus:'identity.users.change_status',userHistory:'identity.users.history',
  roleView:'identity.roles.view',roleCreate:'identity.roles.create',roleEdit:'identity.roles.edit',
  roleGrants:'identity.roles.manage_grants',roleStatus:'identity.roles.change_status',
  roleHistory:'identity.roles.history',roleUsers:'identity.roles.assigned_users',
});
export function denied(){return new ApiFault(403,{code:'ACCESS_DENIED',message:'You do not have permission to perform this action. Contact your administrator.'});}
export function absent(){return new ApiFault(404,{code:'NOT_FOUND',message:'This record is unavailable. Return to the list and refresh.'});}
export function stale(){return new ApiFault(409,{code:'STALE_RECORD',message:'This record has changed. Refresh and review the latest details before saving.'});}
export function protectedAccount(){return new ApiFault(409,{code:'PROTECTED_ACCOUNT',message:'This administrator is protected. Its required access cannot be removed.'});}
export function inactiveRole(){return new ApiFault(409,{code:'ROLE_INACTIVE',field:'roleId',message:'Select an active role before saving this user.'});}
export function exceeds(){return new ApiFault(403,{code:'GRANT_EXCEEDS_ACCESS',message:'You cannot grant one or more selected permissions. Ask the authorized administrator.'});}
export function conflict(){return new ApiFault(409,{code:'OPERATION_CONFLICT',message:'This request was already used for different details. Refresh the record before submitting.'});}
export function invalid(field:string,message:string){return new ApiFault(422,{code:'VALIDATION',field,message});}
export function objectFields(input:unknown,required:readonly string[],optional:readonly string[]=[]):Record<string,unknown>{
  if(!input||typeof input!=='object'||Array.isArray(input))throw invalid('request','Check the entered details and try again.');
  const obj=input as Record<string,unknown>,keys=Object.keys(obj);
  if(required.some(k=>!Object.hasOwn(obj,k))||keys.some(k=>!required.includes(k)&&!optional.includes(k)))throw invalid('request','Check the entered details and try again.');
  return obj;
}
export function name(value:unknown,field='name',max=120):string{
  if(typeof value!=='string')throw invalid(field,'Enter a valid name.');
  const s=value.trim();
  if(!s||[...s].length>max||/[\u0000-\u001f\u007f]/u.test(s))throw invalid(field,'Enter a name between 1 and '+max+' characters.');
  return s;
}
export function description(value:unknown):string{
  if(typeof value!=='string'||[...value].length>500||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(value))throw invalid('description','Enter a description of up to 500 characters.');
  return value.trim();
}
export function id(value:unknown,field='id'):string{
  if(typeof value!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value))throw invalid(field,'Select a valid record.');
  return value.toLowerCase();
}
export function version(value:unknown,field='expectedVersion'):string{
  if(typeof value!=='string'||!/^[1-9][0-9]{0,18}$/.test(value)||BigInt(value)>9223372036854775807n)throw invalid(field,'Refresh the record before trying again.');
  return value;
}
export function nextVersion(value:string):string{
  const n=BigInt(value)+1n;if(n>9223372036854775807n)throw stale();return n.toString();
}
export function bool(value:unknown,field='active'):boolean{
  if(typeof value!=='boolean')throw invalid(field,'Choose a valid option.');return value;
}
export function requireActions(actor:AuthorizedIdentity,...actions:string[]){
  if(actions.some(a=>!actor.actions.includes(a)))throw denied();
}
export function assertCeiling(actor:Pick<AuthorizedIdentity,'actions'|'role'>,keys:readonly string[],sensitive:readonly string[]=[]){
  if(!actor.role.protected&&(keys.some(k=>!actor.actions.includes(k))||keys.some(k=>sensitive.includes(k))))throw exceeds();
}
export function createInput(body:unknown,portal=false){
  const x=objectFields(body,['name','mobile','roleId','active','requestKey'],portal?['employeePortalInitialBranchId']:[]);
  return {name:name(x.name),mobile:normalizeMobile(x.mobile),roleId:id(x.roleId,'roleId'),active:bool(x.active),requestKey:id(x.requestKey,'requestKey'),...portalFields(x,true)};
}
export function editInput(body:unknown,portal=false){
  const x=objectFields(body,['expectedVersion','requestKey'],['name','mobile','roleId','identityChecked',...(portal?['employeePortalBindings']:[])]);
  if(!['name','mobile','roleId'].some(k=>Object.hasOwn(x,k)))throw invalid('request','Enter at least one change.');
  return {expectedVersion:version(x.expectedVersion),requestKey:id(x.requestKey,'requestKey'),
    ...(Object.hasOwn(x,'name')?{name:name(x.name)}:{}),
    ...(Object.hasOwn(x,'mobile')?{mobile:normalizeMobile(x.mobile)}:{}),
    ...(Object.hasOwn(x,'roleId')?{roleId:id(x.roleId,'roleId')}:{}),
    ...(Object.hasOwn(x,'identityChecked')?{identityChecked:bool(x.identityChecked,'identityChecked')}:{}),...portalFields(x),
  };
}
export function maskMobile(value:string):string{return '+91 ••••••'+value.slice(-4);}
export function searchText(value:unknown):string{
  if(value===undefined)return '';
  if(typeof value!=='string'||[...value].length>120||/[\u0000-\u001f\u007f]/u.test(value))throw invalid('search','Enter up to 120 characters to search.');
  return value.trim();
}
export function pageInput(query:unknown,fields:readonly string[]=[]){
  const q=objectFields(query??{},[],['limit','cursor',...fields]);
  const raw=q.limit??'25';
  if(typeof raw!=='string'||!/^[1-9][0-9]?$/.test(raw)||Number(raw)>50)throw invalid('limit','Choose up to 50 records per page.');
  if(q.cursor!==undefined&&(typeof q.cursor!=='string'||q.cursor.length>4096||!/^[A-Za-z0-9_-]+$/.test(q.cursor)))throw invalid('cursor','Refresh the list to continue.');
  return {q,limit:Number(raw),cursor:q.cursor as string|undefined};
}
export function queryActive(value:unknown):boolean|undefined{
  if(value===undefined)return;if(value==='true')return true;if(value==='false')return false;throw invalid('active','Choose a valid account status.');
}
export function prefixPattern(value:string){return value.replace(/[!%_]/g,'!$&')+'%';}
export function mobilePrefix(value:string):string|undefined{
  if(!/^[+0-9 ()-]+$/.test(value))return;
  const s=value.replace(/[ ()-]/g,'');if(s.startsWith('+91')&&/^\+91[6-9][0-9]{0,9}$/.test(s))return s;
  if(/^[6-9][0-9]{0,9}$/.test(s))return '+91'+s;
}
export function cursorBinding(key:Buffer,actor:Pick<AuthorizedIdentity,'user'|'policyVersion'>,route:string,filters:unknown){
  return digest(key,'identity-cursor-v1',actor.user.id,actor.policyVersion,route,JSON.stringify(filters)).toString('hex');
}
export function encodeCursor(key:Buffer,binding:string,anchor:readonly [string,string]):string{
  return sealReference(key,'identity-cursor-v1',binding,JSON.stringify({v:1,anchor})).toString('base64url');
}
export function decodeCursor(key:Buffer,binding:string,cursor:string|undefined):[string,string]|undefined{
  if(cursor===undefined)return;
  try{
    const raw=Buffer.from(cursor,'base64url');
    if(raw.toString('base64url')!==cursor||raw.length<29||raw.length>3072)throw Error('cursor');
    const obj=JSON.parse(openReference(key,'identity-cursor-v1',binding,raw));
    if(obj.v!==1||!Array.isArray(obj.anchor)||obj.anchor.length!==2||typeof obj.anchor[0]!=='string'||obj.anchor[0].length>500)throw Error('cursor');
    return [obj.anchor[0],id(obj.anchor[1])];
  }catch{throw invalid('cursor','Refresh the list to continue.');}
}
export function payloadDigest(key:Buffer,action:string,target:string|null,payload:unknown):Buffer{
  return digest(key,'identity-operation-v1',action,target??'',JSON.stringify(payload));
}
export function assertSamePayload(a:Buffer,b:Buffer){if(!equal(a,b))throw conflict();}

export function userStatusInput(body:unknown,portal=false){const x=objectFields(body,['active','expectedVersion','requestKey'],portal?['employeePortalBindings']:[]);return {active:bool(x.active),expectedVersion:version(x.expectedVersion),requestKey:id(x.requestKey,'requestKey'),...portalFields(x)};}
export function assertUserStatus(target:{protected:boolean;active:boolean;roleActive:boolean;version:string},requested:{active:boolean;expectedVersion:string}){if(target.protected)throw protectedAccount();if(target.version!==requested.expectedVersion)throw stale();if(target.active===requested.active)throw invalid('active','The account already has this status.');if(requested.active&&!target.roleActive)throw inactiveRole();}

export function actionKeys(value:unknown):string[]{
  if(!Array.isArray(value)||value.length>500||value.some(k=>typeof k!=='string'||k.length>160||!/^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/u.test(k)))throw invalid('actionKeys','Select valid delivered permissions.');
  if(new Set(value).size!==value.length)throw invalid('actionKeys','Select each permission only once.');
  return [...value].sort() as string[];
}
export function roleCreateInput(body:unknown){const x=objectFields(body,['name','description','actionKeys','requestKey'],['copyFromRoleId']);return {name:name(x.name,'name',80),description:description(x.description),actionKeys:actionKeys(x.actionKeys),requestKey:id(x.requestKey,'requestKey'),...(Object.hasOwn(x,'copyFromRoleId')?{copyFromRoleId:id(x.copyFromRoleId,'copyFromRoleId')}:{})};}
export function roleEditInput(body:unknown,portal=false){const x=objectFields(body,['expectedVersion','requestKey'],['name','description','actionKeys','expectedAssignmentRevision',...(portal?['employeePortalBindings']:[])]);
  if(!['name','description','actionKeys'].some(k=>Object.hasOwn(x,k)))throw invalid('request','Enter at least one change.');
  if(Object.hasOwn(x,'actionKeys')!==Object.hasOwn(x,'expectedAssignmentRevision'))throw invalid('expectedAssignmentRevision','Review the affected users before saving permissions.');
  return {expectedVersion:version(x.expectedVersion),requestKey:id(x.requestKey,'requestKey'),...(Object.hasOwn(x,'name')?{name:name(x.name,'name',80)}:{}),...(Object.hasOwn(x,'description')?{description:description(x.description)}:{}),...(Object.hasOwn(x,'actionKeys')?{actionKeys:actionKeys(x.actionKeys),expectedAssignmentRevision:version(x.expectedAssignmentRevision,'expectedAssignmentRevision')}:{}),...portalFields(x)};
}
export function assertRoleMutable(actorRoleId:string,role:{id:string;protected:boolean}){if(role.protected)throw protectedAccount();if(actorRoleId===role.id)throw denied();}
export function assertAssignmentRevision(actual:string,expected:string){if(actual!==expected)throw new ApiFault(409,{code:'STALE_MEMBERSHIP',message:'Assigned users have changed. Refresh and review the affected users before continuing.'});}

export function roleStatusInput(body:unknown,portal=false){
 const x=objectFields(body,['active','expectedVersion','expectedAssignmentRevision','expectedAffectedCount','requestKey'],portal?['employeePortalBindings']:[]);
 if(typeof x.expectedAffectedCount!=='number'||!Number.isSafeInteger(x.expectedAffectedCount)||x.expectedAffectedCount<0)throw invalid('expectedAffectedCount','Review the affected users before continuing.');
 return {active:bool(x.active),expectedVersion:version(x.expectedVersion),expectedAssignmentRevision:version(x.expectedAssignmentRevision,'expectedAssignmentRevision'),expectedAffectedCount:x.expectedAffectedCount,requestKey:id(x.requestKey,'requestKey'),...portalFields(x)};
}
export function assertRoleStatus(target:{active:boolean;protected:boolean;version:string;assignmentRevision:string;assignedCount:number},requested:{active:boolean;expectedVersion:string;expectedAssignmentRevision:string;expectedAffectedCount:number}){
 if(target.protected)throw protectedAccount();
 if(target.version!==requested.expectedVersion)throw stale();
 assertAssignmentRevision(target.assignmentRevision,requested.expectedAssignmentRevision);
 if(target.assignedCount!==requested.expectedAffectedCount)throw new ApiFault(409,{code:'STALE_MEMBERSHIP',message:'Assigned users have changed. Refresh and review the affected users before continuing.'});
 if(target.active===requested.active)throw invalid('active','The role already has this status.');
}

export function parsePortalBindings(value:unknown):PortalBinding[]{
 if(!Array.isArray(value)||value.length>1000)throw invalid('employeePortalBindings','Review the affected employees before granting access.');
 const result=value.map(v=>{const x=objectFields(v,['userId','branchId','expectedScopeRevision'],['expectedProfileVersion']);
  return {userId:id(x.userId,'userId'),branchId:id(x.branchId,'branchId'),expectedScopeRevision:x.expectedScopeRevision==='0'?'0':version(x.expectedScopeRevision,'expectedScopeRevision'),...(Object.hasOwn(x,'expectedProfileVersion')?{expectedProfileVersion:version(x.expectedProfileVersion,'expectedProfileVersion')}:{})};
 });
 if(new Set(result.map(x=>x.userId)).size!==result.length)throw invalid('employeePortalBindings','Select one branch for each affected employee.');
 return result.sort((a,b)=>a.userId.localeCompare(b.userId));
}
function portalFields(x:Record<string,unknown>,initial:true):{employeePortalInitialBranchId?:string};
function portalFields(x:Record<string,unknown>,initial?:false):{employeePortalBindings?:PortalBinding[]};
function portalFields(x:Record<string,unknown>,initial=false){
 if(initial)return Object.hasOwn(x,'employeePortalInitialBranchId')?{employeePortalInitialBranchId:id(x.employeePortalInitialBranchId,'employeePortalInitialBranchId')}:{};
 return Object.hasOwn(x,'employeePortalBindings')?{employeePortalBindings:parsePortalBindings(x.employeePortalBindings)}:{};
}
