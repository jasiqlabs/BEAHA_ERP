import {normalizeCustomerMobile,CustomerInputError} from '../customers/public.ts';
import {id,invalid} from '../identity/public.ts';
export const LEAD_STATES=['NEW','IN_PROGRESS','FOLLOW_UP_SCHEDULED','CONVERTED','LOST'] as const;
export type LeadStatus=typeof LEAD_STATES[number];
export function leadFields(raw:unknown,required:readonly string[],optional:readonly string[]=[]){
 if(!raw||typeof raw!=='object'||Array.isArray(raw)||![Object.prototype,null].includes(Object.getPrototypeOf(raw))||required.some(k=>!Object.hasOwn(raw,k))||Object.keys(raw).some(k=>!required.includes(k)&&!optional.includes(k)))throw invalid('request','Review the inquiry details.');
 return raw as Record<string,unknown>;
}
function label(v:unknown,field:string,max:number,optional=false,multi=false){
 if(optional&&(v===undefined||v===null||v===''))return null;
 if(typeof v!=='string'||(multi?/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\p{Surrogate}]/u:/[\u0000-\u001f\u007f-\u009f\p{Surrogate}]/u).test(v))throw invalid(field,'Enter valid inquiry details.');
 const s=v.trim();if([...s].length>max||!s&&!optional)throw invalid(field,'Enter '+field+' of up to '+max+' characters.');return s||null;
}
export function leadDate(v:unknown,field='inquiryDate'){
 if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v)||v.startsWith('0000-'))throw invalid(field,'Choose a valid date.');
 const d=new Date(v+'T00:00:00Z');if(!Number.isFinite(+d)||d.toISOString().slice(0,10)!==v)throw invalid(field,'Choose a valid date.');return v;
}
function mobile(v:unknown,field:string,optional=false){
 if(optional&&(v===undefined||v===null||v===''))return null;
 try{return normalizeCustomerMobile(v);}catch(e){if(e instanceof CustomerInputError)throw invalid(field,e.message);throw e;}
}
export function leadVersion(v:unknown){if(typeof v!=='string'||!/^[1-9][0-9]{0,18}$/.test(v)||BigInt(v)>9223372036854775807n)throw invalid('expectedVersion','Refresh the inquiry and try again.');return v;}
type LeadContactBase={name:string;mobile:string;alternateMobile:string|null;inquiryDate:string;expectedTimeline:string;notes:string|null;customerId:string|null;interestSkuId:string|null;interestText:string|null;requestKey:string};
export function leadContact(raw:unknown,create:true):LeadContactBase&{branchId:string};
export function leadContact(raw:unknown,create:false):LeadContactBase&{expectedVersion:string;customerLinkSpecified:boolean};
export function leadContact(raw:unknown,create:boolean){
 const required=['name','mobile','inquiryDate','expectedTimeline','requestKey',create?'branchId':'expectedVersion'];
 const x=leadFields(raw,required,['customerId','alternateMobile','interestSkuId','interestText','notes']);
 const interestSkuId=x.interestSkuId==null?null:id(x.interestSkuId,'interestSkuId'),interestText=label(x.interestText,'interestText',240,true);
 if(Boolean(interestSkuId)===Boolean(interestText))throw invalid('interestText','Select one verified product or enter manual product interest, not both.');
 return {name:label(x.name,'name',120)!,mobile:mobile(x.mobile,'mobile')!,alternateMobile:mobile(x.alternateMobile,'alternateMobile',true),inquiryDate:leadDate(x.inquiryDate),expectedTimeline:label(x.expectedTimeline,'expectedTimeline',120)!,notes:label(x.notes,'notes',2000,true,true),customerId:x.customerId==null?null:id(x.customerId,'customerId'),interestSkuId,interestText,requestKey:id(x.requestKey,'requestKey'),...(create?{branchId:id(x.branchId,'branchId')}:{expectedVersion:leadVersion(x.expectedVersion),customerLinkSpecified:Object.hasOwn(x,'customerId')})};
}

export function leadAssignment(raw:unknown){
 const x=leadFields(raw,['employeeId','expectedVersion','requestKey']);
 return {employeeId:x.employeeId===null?null:id(x.employeeId,'employeeId'),expectedVersion:leadVersion(x.expectedVersion),requestKey:id(x.requestKey,'requestKey')};
}
export function leadAppointment(value:unknown){
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,3})?)?(?:Z|[+-](?:0\d|1[0-4]):[0-5]\d)$/.test(value))throw invalid('followupAt','Choose a valid follow-up date and time.');
 leadDate(value.slice(0,10),'followupAt');
 const d=new Date(value);if(!Number.isFinite(+d)||d.getUTCFullYear()<1||d.getUTCFullYear()>9999)throw invalid('followupAt','Choose a valid follow-up date and time.');
 return d.toISOString();
}
export function leadFollowup(raw:unknown){
 const x=leadFields(raw,['followupAt','expectedVersion','requestKey']);return {followupAt:leadAppointment(x.followupAt),expectedVersion:leadVersion(x.expectedVersion),requestKey:id(x.requestKey,'requestKey')};
}
export function leadStatusChange(raw:unknown){
 const x=leadFields(raw,['status','expectedVersion','requestKey']);
 if(!LEAD_STATES.some(s=>s===x.status))throw invalid('status','Choose a valid inquiry status.');
 if(x.status==='FOLLOW_UP_SCHEDULED')throw invalid('followupAt','Enter a new follow-up date and time using Schedule follow-up.');
 return {status:x.status as Exclude<LeadStatus,'FOLLOW_UP_SCHEDULED'>,expectedVersion:leadVersion(x.expectedVersion),requestKey:id(x.requestKey,'requestKey')};
}
