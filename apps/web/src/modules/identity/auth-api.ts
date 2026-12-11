import type { AuthMe, AuthResult, OtpFlow, Self, NavItem } from '@beaha/contracts';
import { requestJson, RequestFault } from '../../shared/api.ts';
import {sessionReadRetryable} from './form-review.ts';
function obj(v:unknown):v is Record<string,unknown>{return !!v&&typeof v==='object'&&!Array.isArray(v);}
function strings(v:unknown):v is string[]{return Array.isArray(v)&&v.every(x=>typeof x==='string');}
function invalid():never{throw new RequestFault(0,{code:'INVALID_RESPONSE',message:'The response could not be confirmed.'});}
function self(v:unknown):Self{
  if(!obj(v)||typeof v.id!=='string'||typeof v.name!=='string'||typeof v.mobileDisplay!=='string'||typeof v.roleName!=='string'||typeof v.canUseOperations!=='boolean')return invalid();
  return {id:v.id,name:v.name,mobileDisplay:v.mobileDisplay,roleName:v.roleName,canUseOperations:v.canUseOperations};
}
function flow(v:unknown):OtpFlow{
  if(!obj(v)||typeof v.flowRef!=='string'||typeof v.message!=='string'||typeof v.expiresInSeconds!=='number'||typeof v.resendAfterSeconds!=='number'||!Number.isInteger(v.expiresInSeconds)||!Number.isInteger(v.resendAfterSeconds)||v.expiresInSeconds<0||v.expiresInSeconds>300||v.resendAfterSeconds<0||v.resendAfterSeconds>60)return invalid();
  const devCode=typeof v.devCode==='string'&&/^[0-9]{6}$/.test(v.devCode)?v.devCode:undefined;
  return {flowRef:v.flowRef,message:v.message,expiresInSeconds:v.expiresInSeconds,resendAfterSeconds:v.resendAfterSeconds,...(devCode?{devCode}:{})};
}
function authResult(v:unknown):AuthResult{
  if(!obj(v)||typeof v.csrfToken!=='string')return invalid();
  return {user:self(v.user),csrfToken:v.csrfToken};
}
function me(v:unknown):AuthMe{
  if(!obj(v)||typeof v.policyVersion!=='string'||!strings(v.deliveredActions)||!Array.isArray(v.navigation))return invalid();
  const navigation:NavItem[]=v.navigation.map(n=>{
    if(!obj(n)||typeof n.label!=='string'||typeof n.path!=='string'||!/^\/[a-zA-Z0-9/_-]+$/.test(n.path)||n.path.startsWith('//')||!strings(n.allowedActions))return invalid();
    return {label:n.label,path:n.path,allowedActions:n.allowedActions};
  });
  return {...authResult(v),policyVersion:v.policyVersion,deliveredActions:v.deliveredActions,navigation};
}
async function post(path:string,body:object,csrf?:string){
  return requestJson(path,{method:'POST',body:JSON.stringify(body),headers:csrf?{'X-CSRF-Token':csrf}:{},signal:AbortSignal.timeout(25000)});
}
export const authApi={
  async request(mobile:string){return flow(await post('/auth/otp/request',{mobile}));},
  async resend(flowRef:string){return flow(await post('/auth/otp/resend',{flowRef}));},
  async verify(flowRef:string,code:string){return authResult(await post('/auth/otp/verify',{flowRef,code}));},
  async me(interactive=false){
    const read=()=>requestJson('/auth/me',{signal:AbortSignal.timeout(12000),headers:interactive?{'X-BEAHA-Activity':'interactive'}:{}}).then(me);
    try{return await read();}catch(error){
      // One recovery attempt for a transient session-read failure only. No OTP,
      // logout, or business mutation is replayed, and a 401 is authoritative.
      if(!(error instanceof RequestFault)||!sessionReadRetryable(error.status,error.details.code))throw error;
      await new Promise<void>(resolve=>setTimeout(resolve,250));
      return read();
    }
  },
  async logout(csrf:string){await post('/auth/logout',{},csrf);},
};
export type AuthApi=typeof authApi;
