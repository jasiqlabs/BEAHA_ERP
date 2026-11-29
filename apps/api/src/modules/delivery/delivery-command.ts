import {DeliveryInputError,deliveryTypeName,deliveryCustomerName,deliveryAddress,deliveryInstructions,deliveryDate} from './delivery-input.ts';
function invalid(field:string,message:string):never{throw new DeliveryInputError(field,message);}
function fields(value:unknown,required:readonly string[],optional:readonly string[]=[]):Record<string,unknown>{
 if(!value||typeof value!=='object'||Array.isArray(value)||![Object.prototype,null].includes(Object.getPrototypeOf(value)))return invalid('request','Review the booking details.');
 const x=value as Record<string,unknown>;
 if(required.some(k=>!Object.hasOwn(x,k))||Object.keys(x).some(k=>!required.includes(k)&&!optional.includes(k)))return invalid('request','Review the booking details.');
 return x;
}
export function deliveryRef(value:unknown,field:string):string{
 if(typeof value!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value))return invalid(field,'Choose a valid record and try again.');
 return value.toLowerCase();
}
export function deliveryVersion(value:unknown):string{
 if(typeof value!=='string'||!/^[1-9][0-9]{0,18}$/.test(value)||BigInt(value)>9223372036854775807n)return invalid('expectedVersion','Refresh the record before saving.');return value;
}
function optionalRef(v:unknown,field:string):string|null{return v===undefined||v===null?null:deliveryRef(v,field);}
function active(v:unknown):boolean{if(typeof v!=='boolean')return invalid('active','Choose active or inactive.');return v;}
export type MobileNormalizer=(value:unknown)=>string;
export function deliveryTypeInput(value:unknown,edit:boolean){
 const x=fields(value,['name','requestKey',...(edit?['expectedVersion']:[])],['active']);
 return {name:deliveryTypeName(x.name),requestKey:deliveryRef(x.requestKey,'requestKey'),expectedVersion:edit?deliveryVersion(x.expectedVersion):null,...(Object.hasOwn(x,'active')?{active:active(x.active)}:{})};
}
export function bookingCreate(value:unknown,mobile:MobileNormalizer){
 const x=fields(value,['branchId','customerName','mobile','address','deliveryDate','typeId','requestKey'],['customerId','instructions','photoStageId']);
 return {branchId:deliveryRef(x.branchId,'branchId'),customerId:optionalRef(x.customerId,'customerId'),customerName:deliveryCustomerName(x.customerName),mobile:mobile(x.mobile),address:deliveryAddress(x.address),deliveryDate:deliveryDate(x.deliveryDate),typeId:deliveryRef(x.typeId,'typeId'),instructions:deliveryInstructions(x.instructions),photoStageId:optionalRef(x.photoStageId,'photoStageId'),requestKey:deliveryRef(x.requestKey,'requestKey')};
}
const patchFields=['customerId','customerName','mobile','address','deliveryDate','typeId','instructions','photoStageId'] as const;
export function bookingPatch(value:unknown,mobile:MobileNormalizer){
 const x=fields(value,['expectedVersion','requestKey'],patchFields);
 if(!patchFields.some(k=>Object.hasOwn(x,k)))return invalid('request','Enter at least one booking change.');
 return {expectedVersion:deliveryVersion(x.expectedVersion),requestKey:deliveryRef(x.requestKey,'requestKey'),...(Object.hasOwn(x,'customerId')?{customerId:optionalRef(x.customerId,'customerId')}:{}),...(Object.hasOwn(x,'customerName')?{customerName:deliveryCustomerName(x.customerName)}:{}),...(Object.hasOwn(x,'mobile')?{mobile:mobile(x.mobile)}:{}),...(Object.hasOwn(x,'address')?{address:deliveryAddress(x.address)}:{}),...(Object.hasOwn(x,'deliveryDate')?{deliveryDate:deliveryDate(x.deliveryDate)}:{}),...(Object.hasOwn(x,'typeId')?{typeId:deliveryRef(x.typeId,'typeId')}:{}),...(Object.hasOwn(x,'instructions')?{instructions:deliveryInstructions(x.instructions)}:{}),...(Object.hasOwn(x,'photoStageId')?{photoStageId:optionalRef(x.photoStageId,'photoStageId')}: {})};
}
export type BookingState='PENDING'|'DISPATCHED'|'DELIVERED';
export function requirePending(state:BookingState){if(state!=='PENDING')return invalid('state','This booking has already been dispatched and cannot be edited.');}
export function requireActiveType(type:{active:boolean}|undefined){if(!type?.active)return invalid('typeId','Choose an active delivery type.');}
export function assertSelectedIdentity(name:string,mobile:string,snapshot:{name:string;mobile:string}){
 if(name!==snapshot.name||mobile!==snapshot.mobile)return invalid('customerId','Selected customer details have changed. Choose the customer again.');
}
export type DeliveryStage={id?:string;actor_id:string;branch_id:string;stored_at:Date|null;bound_at:Date|null;bound_booking_id:string|null;deletion_claimed_at:Date|null;deleted_at:Date|null;expires_at:Date};
export function usableDeliveryStage(row:DeliveryStage|undefined,actor:string,branch:string,now:Date):boolean{
 return !!row&&row.actor_id===actor&&row.branch_id===branch&&row.stored_at!==null&&row.bound_at===null&&row.bound_booking_id===null&&row.deletion_claimed_at===null&&row.deleted_at===null&&row.expires_at>now;
}

export function transitionInput(value:unknown){const x=fields(value,['expectedVersion','requestKey']);return {expectedVersion:deliveryVersion(x.expectedVersion),requestKey:deliveryRef(x.requestKey,'requestKey')};}
export function transitionState(state:BookingState,target:'DISPATCHED'|'DELIVERED'):BookingState{
 if(target==='DISPATCHED'&&state==='PENDING'||target==='DELIVERED'&&state==='DISPATCHED')return target;
 return invalid('state',target==='DELIVERED'&&state==='PENDING'?'Dispatch this booking first.':'This booking has already passed the requested state. Refresh the record.');
}
