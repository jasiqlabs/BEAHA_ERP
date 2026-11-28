import {absent,denied,id,invalid,pageInput,searchText,cursorBinding,decodeCursor,encodeCursor,requireAdminKeys,requireActions,stale,nextVersion,changeDigest,assertSamePayload} from '../identity/public.ts';
import type {IdentityAuthService,AuthorizedIdentity,Tx} from '../identity/public.ts';
import {inventoryReadLocations,inventoryInwardLocation} from '../locations/public.ts';
import {inventorySerialProducts,getSkuIdentity} from '../products/public.ts';
import {ApiFault} from '../../platform/http-fault.ts';
import type {PrivateImageStore} from '../../platform/private-image.ts';
import {usableInventoryStage,verifyInventoryStageBytes} from './inventory-photo-preflight.ts';
import type {InventoryPhotoStage} from './inventory-photo-preflight.ts';
import {randomUUID} from 'node:crypto';
export const SERIAL_VIEW='inventory.serial.view',SERIAL_LOOKUP='inventory.serial.lookup',PHOTO_VIEW='inventory.serial.photo_view',PHOTO_EDIT='inventory.serial.photo_edit',PHOTO_UPLOAD='inventory.serial.photo_upload';
type Req={token:unknown;csrf?:unknown};
type Env=Readonly<Record<string,string|undefined>>;
type Unit={id:string;sku_id:string;serial_display:string;state:string;unavailable_reason:string|null;location_id:string|null;transit_source_id:string|null;transit_destination_id:string|null;version:string;product_name:string;item_code:string;location_label:string};
type Photo=InventoryPhotoStage&{content_type:'image/jpeg'|'image/png';current:boolean};
type Receipt={actor_id:string;action_key:string;request_key:string;location_id:string;result_ref:string;result_version:string;payload_digest:Buffer};
const unavailable=()=>new ApiFault(409,{code:'INVENTORY_PHOTO_STAGE_UNAVAILABLE',message:'The selected photo is unavailable. Upload it again.'});
export function photoEligible(u:Pick<Unit,'state'|'unavailable_reason'>){return u.state==='AVAILABLE'||u.state==='UNAVAILABLE'&&u.unavailable_reason==='DAMAGED_RETURN';}
export function serialStateLabel(u:Pick<Unit,'state'|'unavailable_reason'>){return u.state==='AVAILABLE'?'Available':u.state==='IN_TRANSIT'?'In transit':u.state==='SOLD'?'Sold':u.unavailable_reason==='DAMAGED_RETURN'?'Damaged — retained':u.unavailable_reason==='SUPPLIER_RETURN'?'Returned to supplier':'Removed';}
function refs(value:unknown):string[]|undefined{if(value===undefined)return;if(typeof value!=='string'||value.length>3700)throw invalid('locationIds','Choose up to 100 assigned locations.');const r=value.split(',').map(v=>id(v,'locationIds'));if(!r.length||r.length>100||new Set(r).size!==r.length)throw invalid('locationIds','Choose distinct assigned locations.');return r.sort();}
async function scope(tx:Tx,a:AuthorizedIdentity,locations?:string[]){
 const q=inventoryReadLocations(tx,a,SERIAL_VIEW);
 if(locations){q.whereIn('l.id',locations);if((await q.clone()).length!==locations.length)throw denied();}
 return {q};
}
function visibleUnits(tx:Tx,a:AuthorizedIdentity,allowed:ReturnType<typeof inventoryReadLocations>){
 // Correlated existence filters first; the label comes only from the same permitted location set.
 const permitted=allowed.clone().clearSelect().select('l.id');
 const labels=allowed.clone().clearSelect().select('l.name').whereRaw("(l.id=u.location_id OR (u.state='IN_TRANSIT' AND l.id IN (u.transit_source_id,u.transit_destination_id)))").orderBy('l.id').limit(1);
 return tx('inventory_unit as u').join(inventorySerialProducts(a,tx).as('p'),'p.sku_id','u.sku_id')
 .where(function(){this.whereIn('u.location_id',permitted.clone()).orWhere(function(){this.where('u.state','IN_TRANSIT').andWhere(function(){this.whereIn('u.transit_source_id',permitted.clone()).orWhereIn('u.transit_destination_id',permitted.clone());});});})
 .select('u.id','u.sku_id','u.serial_display','u.state','u.unavailable_reason','u.location_id','u.transit_source_id','u.transit_destination_id','u.version','p.product_name','p.item_code',labels.as('location_label'));
}
export async function permittedSerialUnit(tx:Tx,a:AuthorizedIdentity,unitId:string,locations?:string[]){
 const {q:allowed}=await scope(tx,a,locations);
 const row=await visibleUnits(tx,a,allowed).where('u.id',unitId).first() as Unit|undefined;
 if(!row)throw absent();return row;
}
async function project(tx:Tx,a:AuthorizedIdentity,rows:Unit[]){
 const ids=rows.map(r=>r.id);if(!ids.length)return [];
 const imeis=await tx('inventory_imei').whereIn('unit_id',ids).select('unit_id','imei').orderBy('imei') as {unit_id:string;imei:string}[];
 const photos=a.actions.includes(PHOTO_VIEW)?await tx('inventory_photo').whereIn('unit_id',ids).where({current:true}).whereNull('deleted_at').select('unit_id') as {unit_id:string}[]:[];
 const photoIds=new Set(photos.map(p=>p.unit_id)),byUnit=new Map<string,string[]>();
 for(const x of imeis){const v=byUnit.get(x.unit_id)??[];v.push(x.imei);byUnit.set(x.unit_id,v);}
 return rows.map(u=>({unitRef:u.id,productLabel:u.product_name+' · '+u.item_code,serialDisplay:u.serial_display,imeis:byUnit.get(u.id)??[],stateLabel:serialStateLabel(u),locationLabel:u.location_label,version:String(u.version),photoAvailable:photoIds.has(u.id),allowedActions:[SERIAL_VIEW,...(a.actions.includes('inventory.movement.view')?['inventory.movement.view']:[]),...(a.actions.includes(PHOTO_VIEW)?[PHOTO_VIEW]:[]),...(photoEligible(u)&&a.actions.includes(PHOTO_EDIT)&&a.actions.includes(PHOTO_UPLOAD)?[PHOTO_EDIT]:[])]}));
}
function detailLocation(input:unknown){const {q}=pageInput(input,['locationId']);if(q.limit!==undefined||q.cursor!==undefined)throw invalid('request','Review the serial selection.');return id(q.locationId,'locationId');}
function replacement(body:unknown){if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).length!==3||!('stageId'in body)||!('expectedVersion'in body)||!('requestKey'in body))throw invalid('photo','Choose a staged image and current version.');const version=body.expectedVersion;if(typeof version!=='string'||! /^[1-9][0-9]{0,18}$/.test(version)||BigInt(version)>9223372036854775807n)throw invalid('expectedVersion','Reload the unit before editing.');return {stageId:id(body.stageId,'stageId'),expectedVersion:version,requestKey:id(body.requestKey,'requestKey')};}
async function clock(tx:Tx){return (await tx.raw('SELECT clock_timestamp() AS now')).rows[0].now as Date;}
export class InventorySerialService{
 private readonly auth:IdentityAuthService;
 private readonly env:Env;
 private readonly images:PrivateImageStore;
 constructor(auth:IdentityAuthService,env:Env,images:PrivateImageStore){this.auth=auth;this.env=env;this.images=images;}
 async list(req:Req,input:unknown){
  const {q,limit,cursor}=pageInput(input,['locationIds','search']),locations=refs(q.locationIds),search=searchText(q.search),keys=requireAdminKeys(this.env);
  return this.auth.authorize(req.token,{actions:[SERIAL_VIEW,...(search?[SERIAL_LOOKUP]:[])],interactive:true},async(tx,a)=>{
   const {q:allowed}=await scope(tx,a,locations),binding=cursorBinding(keys.cursor,a,'inventory-serials',{locations:locations??null,search,limit}),anchor=decodeCursor(keys.cursor,binding,cursor),query=visibleUnits(tx,a,allowed);
   if(search)query.where(function(){this.whereRaw('u.serial_key=lower(?)',[search]).orWhere('p.barcode_key',search).orWhereRaw('lower(p.item_code)=lower(?)',[search]);if(/^[0-9]{15}$/.test(search))this.orWhereIn('u.id',tx('inventory_imei').where({imei:search}).select('unit_id'));});
   if(anchor)query.whereRaw('(u.serial_key,u.id) > (?,?::uuid)',anchor);
   const rows=await query.select('u.serial_key').orderBy('u.serial_key').orderBy('u.id').limit(limit+1) as (Unit&{serial_key:string})[],page=rows.slice(0,limit),last=page.at(-1);
   return {items:await project(tx,a,page),nextCursor:rows.length>limit&&last?encodeCursor(keys.cursor,binding,[last.serial_key,last.id]):null};
  });
 }
 async detail(req:Req,value:unknown,input:unknown){const unitId=id(value),locationId=detailLocation(input);return this.auth.authorize(req.token,{actions:[SERIAL_VIEW],interactive:true},async(tx,a)=>(await project(tx,a,[await permittedSerialUnit(tx,a,unitId,[locationId])]))[0]);}
 async photo(req:Req,value:unknown,input:unknown){
  const unitId=id(value),locationId=detailLocation(input),opts={actions:[SERIAL_VIEW,PHOTO_VIEW],interactive:true};
  const readCurrent=async(tx:Tx,a:AuthorizedIdentity)=>{await permittedSerialUnit(tx,a,unitId,[locationId]);const row=await tx<Photo>('inventory_photo').where({unit_id:unitId,current:true}).whereNull('deleted_at').first();if(!row)throw absent();return row;};
  const before=await this.auth.authorize(req.token,opts,readCurrent);
  let bytes:Buffer;try{bytes=await this.images.read(before.storage_ref,before.byte_size,before.sha256);}catch{throw new ApiFault(503,{code:'INVENTORY_PHOTO_STORAGE_UNAVAILABLE',message:'The photo is temporarily unavailable.'});}
  const after=await this.auth.authorize(req.token,opts,readCurrent);if(after.id!==before.id)throw stale();return {bytes,contentType:before.content_type};
 }
 async replace(req:Req,value:unknown,input:unknown,body:unknown){
  const unitId=id(value),locationId=detailLocation(input),x=replacement(body),keys=requireAdminKeys(this.env),digest=changeDigest(keys.operation,PHOTO_EDIT,unitId,{...x,locationId}),opts={actions:[SERIAL_VIEW,PHOTO_EDIT,PHOTO_UPLOAD],mutation:true,csrf:req.csrf};
  const prior=async(tx:Tx,a:AuthorizedIdentity)=>{await tx.raw('SELECT pg_advisory_xact_lock(hashtextextended(?,0))',['inventory-photo-edit|'+a.user.id+'|'+x.requestKey]);const r=await tx<Receipt>('inventory_operation').where({actor_id:a.user.id,action_key:PHOTO_EDIT,request_key:x.requestKey}).first();if(r){if(r.location_id!==locationId||r.result_ref!==unitId)throw denied();await permittedSerialUnit(tx,a,unitId,[locationId]);assertSamePayload(r.payload_digest,digest);return {resultRef:r.result_ref,resultVersion:String(r.result_version),state:'CONFIRMED' as const};}return undefined;};
  const pre=await this.auth.authorize(req.token,opts,async(tx,a)=>{await inventoryInwardLocation(tx,a,locationId,PHOTO_EDIT);const result=await prior(tx,a);if(result)return {result};const u=await permittedSerialUnit(tx,a,unitId,[locationId]);if(!photoEligible(u)||u.location_id!==locationId)throw denied();const stage=await tx<Photo>('inventory_photo').where({id:x.stageId,actor_id:a.user.id,location_id:locationId}).first();if(!stage||!usableInventoryStage(stage,a.user.id,locationId,await clock(tx)))throw unavailable();return {stage};});
  if(pre.result)return pre.result;
  if(!await verifyInventoryStageBytes([pre.stage!],this.images))throw unavailable();
  return this.auth.authorize(req.token,opts,async(tx,a)=>{
   await inventoryInwardLocation(tx,a,locationId,PHOTO_EDIT);const result=await prior(tx,a);if(result)return result;
   const hint=await permittedSerialUnit(tx,a,unitId,[locationId]);await getSkuIdentity(hint.sku_id,tx);
   const stage=await tx<Photo>('inventory_photo').where({id:x.stageId,actor_id:a.user.id,location_id:locationId}).forUpdate().first();
   if(!stage||!usableInventoryStage(stage,a.user.id,locationId,await clock(tx)))throw unavailable();
   const u=await tx<Unit>('inventory_unit').where({id:unitId,location_id:locationId,sku_id:hint.sku_id}).forUpdate().first();
   if(!u||!photoEligible(u))throw denied();if(String(u.version)!==x.expectedVersion)throw stale();
   const now=await clock(tx);if(!usableInventoryStage(stage,a.user.id,locationId,now))throw unavailable();
   await tx('inventory_photo').where({unit_id:unitId,current:true}).update({current:false});
   if(await tx('inventory_photo').where({id:stage.id,actor_id:a.user.id,location_id:locationId}).whereNull('unit_id').whereNull('delete_claimed_at').where('expires_at','>',now).update({unit_id:unitId,bound_at:now,current:true})!==1)throw unavailable();
   const version=nextVersion(String(u.version));if(await tx('inventory_unit').where({id:unitId,version:u.version}).update({version,updated_at:now})!==1)throw stale();
   await tx('inventory_audit').insert({id:randomUUID(),actor_id:a.user.id,action_key:PHOTO_EDIT,location_id:locationId,source_ref:unitId,request_key:x.requestKey,safe_changes:JSON.stringify({event:'photo_replaced',version,policyVersion:a.policyVersion})});
   await tx('inventory_operation').insert({actor_id:a.user.id,action_key:PHOTO_EDIT,request_key:x.requestKey,location_id:locationId,payload_digest:digest,result_ref:unitId,result_version:version});
   return {resultRef:unitId,resultVersion:version,state:'CONFIRMED' as const};
  });
 }
 async operation(req:Req,value:unknown){const key=id(value,'requestKey');return this.auth.authorize(req.token,{actions:[SERIAL_VIEW,PHOTO_EDIT,PHOTO_UPLOAD],interactive:true},async(tx,a)=>{const row=await tx<Receipt>('inventory_operation').where({actor_id:a.user.id,action_key:PHOTO_EDIT,request_key:key}).first();if(!row)throw absent();await permittedSerialUnit(tx,a,row.result_ref,[row.location_id]);return {resultRef:row.result_ref,resultVersion:String(row.result_version),state:'CONFIRMED' as const};});}
}
