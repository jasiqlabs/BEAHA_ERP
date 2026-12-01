import {noteWorkspaceChange} from '../../platform/workspace-changes.ts';
import {randomUUID} from 'node:crypto';
import {absent,denied,invalid,id,stale,nextVersion,requireAdminKeys,changeDigest,assertSamePayload,requireActions} from '../identity/public.ts';
import type {IdentityAuthService,AuthorizedIdentity,Tx} from '../identity/public.ts';
import {deliveryBranch,deliveryBranches} from '../locations/public.ts';
import {customerSnapshot,normalizeCustomerMobile,CustomerInputError} from '../customers/public.ts';
import {ApiFault} from '../../platform/http-fault.ts';
import {DeliveryInputError} from './delivery-input.ts';
import {deliveryTypeInput,bookingCreate,bookingPatch,requirePending,requireActiveType,assertSelectedIdentity,usableDeliveryStage,transitionInput,transitionState} from './delivery-command.ts';
import type {BookingState,DeliveryStage} from './delivery-command.ts';

export const D=Object.freeze({typeView:'delivery.types.view',typeManage:'delivery.types.manage',view:'delivery.bookings.view',create:'delivery.bookings.create',edit:'delivery.bookings.edit',dispatch:'delivery.bookings.dispatch',deliver:'delivery.bookings.deliver',history:'delivery.bookings.history',photoView:'delivery.bookings.photo_view',photoUpload:'delivery.bookings.photo_upload',dashboard:'delivery.dashboard.view'} as const);
export type DeliveryReq={token:unknown;csrf?:unknown};
type Env=Readonly<Record<string,string|undefined>>;
export type TypeRow={id:string;name:string;active:boolean;version:string};
export type BookingRow={id:string;number:string;branch_id:string;customer_id:string|null;customer_name:string;mobile_e164:string;address:string;delivery_date:string;type_id:string;type_name_snapshot:string;instructions:string|null;photo_id:string|null;source_sale_ref:string|null;state:BookingState;version:string;created_by:string};
type Receipt={actor_id:string;action_key:string;request_key:string;branch_id:string|null;payload_digest:Buffer;booking_id:string|null;type_id:string|null;result_version:string};
type Contact={customerId:string|null;customerName:string;mobile:string;address:string};
type WriteAction=typeof D.create|typeof D.edit;
export function input<T>(parse:()=>T):T{try{return parse();}catch(e){if(e instanceof DeliveryInputError||e instanceof CustomerInputError)throw invalid(e.field,e.message);throw e;}}
function stageUnavailable():never{throw new ApiFault(409,{code:'DELIVERY_PHOTO_UNAVAILABLE',field:'photoStageId',message:'The selected photo is unavailable. Upload it again.'});}
function duplicateType(e:unknown):never{if(e&&typeof e==='object'&&'code'in e&&e.code==='23505'&&'constraint'in e&&e.constraint==='delivery_type_name_key_key')throw new ApiFault(409,{code:'DUPLICATE_DELIVERY_TYPE',field:'name',message:'This delivery type already exists. Choose a different name.'});throw e;}
export function assertTypeAdmin(a:AuthorizedIdentity){requireActions(a,D.typeManage);if(!a.role.protected)throw denied();}
export async function clock(tx:Tx):Promise<Date>{return (await tx.raw('SELECT clock_timestamp() AS now')).rows[0].now as Date;}
async function operationLock(tx:Tx,a:AuthorizedIdentity,action:string,key:string){await tx.raw('SELECT pg_advisory_xact_lock(hashtextextended(?,0))',['delivery|operation|'+a.user.id+'|'+action+'|'+key]);}
async function previous(tx:Tx,a:AuthorizedIdentity,action:string,key:string){return tx<Receipt>('delivery_operation').where({actor_id:a.user.id,action_key:action,request_key:key}).first();}
function confirmation(r:Receipt){return {state:'CONFIRMED' as const,resultRef:(r.booking_id??r.type_id)!,resultVersion:String(r.result_version)};}
async function authorizeReceipt(tx:Tx,a:AuthorizedIdentity,r:Receipt){
 if(r.action_key===D.typeManage){assertTypeAdmin(a);if(!r.type_id||r.branch_id||r.booking_id)throw absent();}
 else{if(!r.branch_id||!r.booking_id||r.type_id)throw absent();await deliveryBranch(tx,a,r.action_key,r.branch_id);}
 return confirmation(r);
}
async function evidence(tx:Tx,a:AuthorizedIdentity,action:string,key:string,digest:Buffer,target:{kind:'TYPE'|'BOOKING';id:string;branch:string|null;version:string},safe:object){
 const r:Receipt={actor_id:a.user.id,action_key:action,request_key:key,branch_id:target.branch,payload_digest:digest,booking_id:target.kind==='BOOKING'?target.id:null,type_id:target.kind==='TYPE'?target.id:null,result_version:target.version};
 await tx('delivery_operation').insert(r);
 await tx('delivery_audit').insert({id:randomUUID(),actor_id:a.user.id,action_key:action,target_kind:target.kind,target_ref:target.id,branch_id:target.branch,request_key:key,redacted_changes:JSON.stringify(safe)});
 noteWorkspaceChange(tx,target.branch,'delivery');
 return confirmation(r);
}
async function visibleBranch(tx:Tx,a:AuthorizedIdentity,action:string,target:string){
 const r=await tx('delivery_booking').where({id:target}).whereIn('branch_id',deliveryBranches(tx,a,action).clearSelect().select('l.id')).first('branch_id') as {branch_id:string}|undefined;
 if(!r)throw absent();return r.branch_id;
}
export async function lockBooking(tx:Tx,a:AuthorizedIdentity,action:string,target:string,branch:string){
 requireActions(a,action);
 const row=await tx<BookingRow>('delivery_booking').where({id:target,branch_id:branch}).forUpdate().first();
 if(!row)throw absent();return row;
}
async function selectedContact(tx:Tx,a:AuthorizedIdentity,branch:string,action:WriteAction,c:Contact){
 if(c.customerId){const snapshot=await customerSnapshot(a,branch,c.customerId,tx,action);input(()=>assertSelectedIdentity(c.customerName,c.mobile,snapshot));}
}
async function activeType(tx:Tx,typeId:string):Promise<TypeRow>{const row=await tx<TypeRow>('delivery_type').where({id:typeId}).forShare().first();input(()=>requireActiveType(row));return row!;}
async function lockStage(tx:Tx,a:AuthorizedIdentity,branch:string,stageId:string){
 requireActions(a,D.photoUpload);
 const row=await tx<DeliveryStage>('delivery_photo').where({id:stageId,actor_id:a.user.id,branch_id:branch}).forUpdate().first();
 if(!usableDeliveryStage(row,a.user.id,branch,await clock(tx)))stageUnavailable();
}
async function bindStage(tx:Tx,a:AuthorizedIdentity,branch:string,target:string,stageId:string){
 const now=await clock(tx);
 if(await tx('delivery_photo').where({id:stageId,actor_id:a.user.id,branch_id:branch}).whereNull('bound_at').whereNull('bound_booking_id').whereNotNull('stored_at').whereNull('deletion_claimed_at').whereNull('deleted_at').where('expires_at','>',now).update({bound_at:now,bound_booking_id:target})!==1)stageUnavailable();
}
export class DeliveryService{
 private readonly auth:IdentityAuthService;
 private readonly env:Env;
 constructor(auth:IdentityAuthService,env:Env){this.auth=auth;this.env=env;}
 async saveType(req:DeliveryReq,value:unknown,body:unknown){
  const target=value===null?null:id(value,'typeId'),x=input(()=>deliveryTypeInput(body,target!==null)),action=D.typeManage;
  const digest=changeDigest(requireAdminKeys(this.env).operation,action,target,x);
  try{return await this.auth.authorize(req.token,{actions:[action],mutation:true,exclusive:true,csrf:req.csrf},async(tx,a)=>{
   assertTypeAdmin(a);await operationLock(tx,a,action,x.requestKey);
   const old=await previous(tx,a,action,x.requestKey);if(old){const result=await authorizeReceipt(tx,a,old);assertSamePayload(old.payload_digest,digest);return result;}
   const row=target?await tx<TypeRow>('delivery_type').where({id:target}).forUpdate().first():undefined;
   if(target&&!row)throw absent();if(row&&String(row.version)!==x.expectedVersion)throw stale();
   const ref=target??randomUUID(),version=row?nextVersion(String(row.version)):'1',active=x.active??row?.active??true;
   if(row){if(await tx('delivery_type').where({id:ref,version:row.version}).update({name:x.name,active,version})!==1)throw stale();}
   else await tx('delivery_type').insert({id:ref,name:x.name,active,version});
   return evidence(tx,a,action,x.requestKey,digest,{kind:'TYPE',id:ref,branch:null,version},{event:row?'edited':'created',active});
  });}catch(e){return duplicateType(e);}
 }
 create(req:DeliveryReq,body:unknown){
  const x=input(()=>bookingCreate(body,normalizeCustomerMobile)),action=D.create,digest=changeDigest(requireAdminKeys(this.env).operation,action,null,x);
  return this.auth.authorize(req.token,{actions:[action],mutation:true,csrf:req.csrf},async(tx,a)=>{
   // Serialize against branch status and same logical request before owner locks.
   await deliveryBranch(tx,a,action,x.branchId,true);await operationLock(tx,a,action,x.requestKey);
   const old=await previous(tx,a,action,x.requestKey);if(old){const result=await authorizeReceipt(tx,a,old);assertSamePayload(old.payload_digest,digest);return result;}
   await selectedContact(tx,a,x.branchId,action,x);const type=await activeType(tx,x.typeId);
   if(x.photoStageId)await lockStage(tx,a,x.branchId,x.photoStageId);
   const ref=randomUUID(),version='1';
   await tx('delivery_booking').insert({id:ref,branch_id:x.branchId,customer_id:x.customerId,customer_name:x.customerName,mobile_e164:x.mobile,address:x.address,delivery_date:x.deliveryDate,type_id:type.id,type_name_snapshot:type.name,instructions:x.instructions,photo_id:x.photoStageId,state:'PENDING',version,created_by:a.user.id});
   if(x.photoStageId)await bindStage(tx,a,x.branchId,ref,x.photoStageId);
   await tx('delivery_status_history').insert({id:randomUUID(),booking_id:ref,from_state:null,to_state:'PENDING',actor_id:a.user.id});
   return evidence(tx,a,action,x.requestKey,digest,{kind:'BOOKING',id:ref,branch:x.branchId,version},{event:'created',selectedCustomer:x.customerId!==null,photoAttached:x.photoStageId!==null});
  });
 }
 edit(req:DeliveryReq,value:unknown,body:unknown){
  const target=id(value,'bookingId'),x=input(()=>bookingPatch(body,normalizeCustomerMobile)),action=D.edit,digest=changeDigest(requireAdminKeys(this.env).operation,action,target,x);
  return this.auth.authorize(req.token,{actions:[action],mutation:true,csrf:req.csrf},async(tx,a)=>{
   const branch=await visibleBranch(tx,a,action,target);await deliveryBranch(tx,a,action,branch,true);await operationLock(tx,a,action,x.requestKey);
   const old=await previous(tx,a,action,x.requestKey);if(old){const result=await authorizeReceipt(tx,a,old);assertSamePayload(old.payload_digest,digest);return result;}
   const row=await lockBooking(tx,a,action,target,branch);input(()=>requirePending(row.state));
   if(String(row.version)!==x.expectedVersion)throw stale();
   if(x.customerId!==undefined&&x.customerId!==row.customer_id&&(x.customerName===undefined||x.mobile===undefined))throw invalid('customerId','Review the new customer name and mobile.');
   const c:Contact={customerId:x.customerId===undefined?row.customer_id:x.customerId,customerName:x.customerName??row.customer_name,mobile:x.mobile??row.mobile_e164,address:x.address??row.address};
   if(x.customerId!==undefined||x.customerName!==undefined||x.mobile!==undefined)await selectedContact(tx,a,branch,action,c);
   const newType=x.typeId!==undefined&&x.typeId!==row.type_id?await activeType(tx,x.typeId):null;
   if(x.photoStageId!==undefined){requireActions(a,D.photoUpload);if(x.photoStageId)await lockStage(tx,a,branch,x.photoStageId);}
   const photoId=x.photoStageId===undefined?row.photo_id:x.photoStageId,version=nextVersion(String(row.version));
   const data={customer_id:c.customerId,customer_name:c.customerName,mobile_e164:c.mobile,address:c.address,type_id:newType?.id??row.type_id,type_name_snapshot:newType?.name??row.type_name_snapshot,instructions:x.instructions===undefined?row.instructions:x.instructions,photo_id:photoId,...(x.deliveryDate!==undefined?{delivery_date:x.deliveryDate}:{}),version,updated_at:tx.raw('clock_timestamp()')};
   if(await tx('delivery_booking').where({id:target,branch_id:branch,version:row.version,state:'PENDING'}).update(data)!==1)throw stale();
   if(x.photoStageId)await bindStage(tx,a,branch,target,x.photoStageId);
   return evidence(tx,a,action,x.requestKey,digest,{kind:'BOOKING',id:target,branch,version},{event:'edited',fields:Object.keys(x).filter(k=>k!=='requestKey'&&k!=='expectedVersion'),photoChanged:x.photoStageId!==undefined});
  });
 }
 transition(req:DeliveryReq,value:unknown,body:unknown,targetState:'DISPATCHED'|'DELIVERED'){
  const target=id(value,'bookingId'),x=input(()=>transitionInput(body)),action=targetState==='DISPATCHED'?D.dispatch:D.deliver,digest=changeDigest(requireAdminKeys(this.env).operation,action,target,x);
  return this.auth.authorize(req.token,{actions:[action],mutation:true,csrf:req.csrf},async(tx,a)=>{
   const branch=await visibleBranch(tx,a,action,target);await deliveryBranch(tx,a,action,branch,true);await operationLock(tx,a,action,x.requestKey);
   const old=await previous(tx,a,action,x.requestKey);if(old){const result=await authorizeReceipt(tx,a,old);assertSamePayload(old.payload_digest,digest);return result;}
   const row=await lockBooking(tx,a,action,target,branch);if(String(row.version)!==x.expectedVersion)throw stale();
   const from=row.state,state=input(()=>transitionState(from,targetState)),version=nextVersion(String(row.version));
   if(await tx('delivery_booking').where({id:target,branch_id:branch,version:row.version,state:from}).update({state,version,updated_at:tx.raw('clock_timestamp()')})!==1)throw stale();
   await tx('delivery_status_history').insert({id:randomUUID(),booking_id:target,from_state:from,to_state:state,actor_id:a.user.id});
   return evidence(tx,a,action,x.requestKey,digest,{kind:'BOOKING',id:target,branch,version},{event:'state_changed',from,to:state});
  });
 }
 operation(req:DeliveryReq,value:unknown,action:unknown){
  const key=id(value,'requestKey');if(action!==D.typeManage&&action!==D.create&&action!==D.edit&&action!==D.dispatch&&action!==D.deliver)throw invalid('action','Choose the original delivery operation.');
  return this.auth.authorize(req.token,{actions:[action],interactive:true},async(tx,a)=>{const r=await previous(tx,a,action,key);if(!r)throw absent();return authorizeReceipt(tx,a,r);});
 }
}

/** Runs under BE02 exclusive policy/branch guard; no unresolved booking can be orphaned. */
export async function deliveryLocationObligation(branchId:string,tx:Tx):Promise<'BLOCKED'|'CLEAR'>{
 const row=await tx('delivery_booking').where({branch_id:branchId}).whereIn('state',['PENDING','DISPATCHED']).first('id');
 return row?'BLOCKED':'CLEAR';
}

/** BE12 receiving boundary. BE13 owns the real eligible sale, identity guard,
 * branch/customer locks and transaction. No independent commit or public route.
 * Prepare before discount/wallet/stock/series locks; finalize in the identical Tx. */
export type SaleDeliveryInput={actor:AuthorizedIdentity;saleRef:string;branchId:string;customerSnapshot:{id:string;name:string;mobile:string};address:string;deliveryDate:string;typeId:string;instructions?:string|null;photoStageId?:string|null;requestKey:string};
export type SaleDeliveryPreparation=Readonly<{saleRef:string}>;
const SALE='sales.pos.complete';
type SalePrepared={tx:Tx;actor:AuthorizedIdentity;x:ReturnType<typeof bookingCreate>;source:string;digest:Buffer;type:TypeRow|null;replay:Receipt|null};
const preparedSales=new WeakMap<SaleDeliveryPreparation,SalePrepared>();
function saleConflict():never{throw new ApiFault(409,{code:'DELIVERY_SOURCE_CONFLICT',message:'This sale already has a delivery booking. Check the original sale outcome.'});}
function saleActor(a:AuthorizedIdentity){if(!a.user.active||!a.role.active||a.user.role_id!==a.role.id)throw denied();requireActions(a,SALE,'customers.lookup');}
export async function prepareForSale(v:SaleDeliveryInput,tx:Tx,env:Env):Promise<SaleDeliveryPreparation>{
 const a=v.actor;saleActor(a);
 const source=id(v.saleRef,'saleRef');
 const x=input(()=>bookingCreate({branchId:v.branchId,customerId:v.customerSnapshot.id,customerName:v.customerSnapshot.name,mobile:v.customerSnapshot.mobile,address:v.address,deliveryDate:v.deliveryDate,typeId:v.typeId,instructions:v.instructions,photoStageId:v.photoStageId,requestKey:v.requestKey},normalizeCustomerMobile));
 const digest=changeDigest(requireAdminKeys(env).operation,SALE,source,x);
 await deliveryBranch(tx,a,SALE,x.branchId,true);
 // All receiving locks are acquired here, not after wallet/stock/series.
 for(const lock of ['delivery|sale|'+source,'delivery|operation|'+a.user.id+'|'+SALE+'|'+x.requestKey].sort())await tx.raw('SELECT pg_advisory_xact_lock(hashtextextended(?,0))',[lock]);
 const old=await previous(tx,a,SALE,x.requestKey),existing=await tx<BookingRow>('delivery_booking').where({source_sale_ref:source,branch_id:x.branchId}).first();
 let type:TypeRow|null=null;
 if(old||existing){
  if(!old||!existing||old.booking_id!==existing.id||old.branch_id!==x.branchId||existing.branch_id!==x.branchId||old.result_version.toString()!=='1')saleConflict();
  assertSamePayload(old.payload_digest,digest);
 }else{
  const snapshot=await customerSnapshot(a,x.branchId,x.customerId!,tx,SALE);input(()=>assertSelectedIdentity(x.customerName,x.mobile,snapshot));
  type=await activeType(tx,x.typeId);
  if(x.photoStageId)await lockStage(tx,a,x.branchId,x.photoStageId);
 }
 const ticket=Object.freeze({saleRef:source});preparedSales.set(ticket,{tx,actor:a,x,source,digest,type,replay:old??null});return ticket;
}
export async function createForSale(ticket:SaleDeliveryPreparation,tx:Tx){
 const p=preparedSales.get(ticket);if(!p||p.tx!==tx)throw denied();
 const {actor:a,x,source,digest,type}=p;saleActor(a);
 const old=await previous(tx,a,SALE,x.requestKey);
 if(old){
  const existing=await tx<BookingRow>('delivery_booking').where({id:old.booking_id!,branch_id:x.branchId,source_sale_ref:source}).first();
  if(!existing||old.branch_id!==x.branchId)saleConflict();
  assertSamePayload(old.payload_digest,digest);return confirmation(old);
 }
 if(p.replay||!type)throw absent();
 // The prepared type/photo remain locked in this caller transaction. Recheck
 // the stage's time and binding in bindStage; a failed bind aborts the caller.
 const ref=randomUUID(),version='1';
 try{
  await tx('delivery_booking').insert({id:ref,branch_id:x.branchId,customer_id:x.customerId,customer_name:x.customerName,mobile_e164:x.mobile,address:x.address,delivery_date:x.deliveryDate,type_id:type.id,type_name_snapshot:type.name,instructions:x.instructions,photo_id:x.photoStageId,source_sale_ref:source,state:'PENDING',version,created_by:a.user.id});
  if(x.photoStageId)await bindStage(tx,a,x.branchId,ref,x.photoStageId);
  await tx('delivery_status_history').insert({id:randomUUID(),booking_id:ref,from_state:null,to_state:'PENDING',actor_id:a.user.id});
  return await evidence(tx,a,SALE,x.requestKey,digest,{kind:'BOOKING',id:ref,branch:x.branchId,version},{event:'sale_linked',photoAttached:x.photoStageId!==null});
 }catch(e){if(e&&typeof e==='object'&&'code'in e&&e.code==='23505')saleConflict();throw e;}
}

import {resolveScope} from '../locations/public.ts';
/** POS quote preflight: no sale/operation lock, booking, binding or storage I/O. */
export async function reviewSaleDelivery(tx:Tx,a:AuthorizedIdentity,branchId:string,details:{typeId:string;photoStageId?:string}){
 requireActions(a,'sales.pos.view','sales.pos.quote','customers.lookup');
 const scope=await resolveScope(a,'sales.pos.quote',id(branchId,'branchId'),'CURRENT_READ',tx);
 if(scope.type!=='BRANCH')throw denied();
 const type=await activeType(tx,id(details.typeId,'typeId'));
 if(details.photoStageId){
  requireActions(a,D.photoUpload);
  const row=await tx<DeliveryStage>('delivery_photo').where({id:id(details.photoStageId,'photoStageId'),actor_id:a.user.id,branch_id:scope.id}).forShare().first();
  if(!usableDeliveryStage(row,a.user.id,scope.id,await clock(tx)))stageUnavailable();
 }
 return {typeName:type.name,typeVersion:String(type.version)};
}

/** Exact currently locked delivery type for the sale review digest. No extra
 * photo lock, public customer data or re-reading a different preparation. */
export function saleDeliveryPreparationFacts(ticket:SaleDeliveryPreparation,tx:Tx){
 const p=preparedSales.get(ticket);if(!p||p.tx!==tx||!p.type||p.replay)throw denied();
 return {typeName:p.type.name,typeVersion:String(p.type.version)};
}
