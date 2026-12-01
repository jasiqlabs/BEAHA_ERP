import {noteWorkspaceChange} from '../../platform/workspace-changes.ts';
import {createHash,randomUUID} from 'node:crypto';
import {ApiFault} from '../../platform/http-fault.ts';
import {absent,denied,invalid,id,stale,nextVersion,requireAdminKeys,requireActions,changeDigest,assertSamePayload} from '../identity/public.ts';
import type {IdentityAuthService,AuthorizedIdentity,Tx} from '../identity/public.ts';
import {inventoryInwardLocation,resolveScope} from '../locations/public.ts';
import {prepareInventoryInward,skuRefsForStockIdentityGuard} from '../products/public.ts';
import {InventoryInputError,parseInwardEntry,quantityScaled,quantityText,validateInwardLine} from './inventory-input.ts';

import {usableInventoryStage,verifyInventoryStageBytes} from './inventory-photo-preflight.ts';
import type {InventoryPhotoStage,StageByteReader} from './inventory-photo-preflight.ts';

export const INWARD='inventory.inward';
const PHOTO_UPLOAD='inventory.serial.photo_upload';
type Request={token:unknown;csrf?:unknown};
type Receipt={actor_id:string;action_key:string;request_key:string;location_id:string;payload_digest:Buffer;result_ref:string;result_version:string};
type Balance={location_id:string;sku_id:string;available_qty:string;version:string};
type Stage=InventoryPhotoStage;
type Entry={id:string;number:string;location_id:string;kind:'INWARD'|'OUTWARD';occurred_at:Date};
type EntryLine={id:string;entry_id:string;sku_name:string;base_qty:string};
const zero=/^0(?:\.0{1,6})?$/;
export function parse<T>(fn:()=>T):T{try{return fn();}catch(e){if(e instanceof InventoryInputError)throw invalid(e.field,e.message);throw e;}}
const stageFault=()=>new ApiFault(409,{code:'INVENTORY_PHOTO_STAGE_UNAVAILABLE',field:'photoStageId',message:'The selected photo is unavailable. Upload it again before confirming this entry.'});
export function mapStockWriteError(e:unknown):never{
 if(e&&typeof e==='object'&&'code'in e&&e.code==='23505'&&'constraint'in e){
  if(e.constraint==='inventory_family_serial_unique'||e.constraint==='inventory_manufacturer_serial_unique')throw new ApiFault(409,{code:'DUPLICATE_SERIAL',field:'serial',message:'This serial number is already recorded. Review the physical item.'});
  if(e.constraint==='inventory_imei_pkey')throw new ApiFault(409,{code:'DUPLICATE_IMEI',field:'imei',message:'This IMEI is already used. Review the physical item.'});
 }
 if(e&&typeof e==='object'&&'code'in e&&(e.code==='40001'||e.code==='40P01'))throw new ApiFault(409,{code:'STOCK_RETRY',message:'Stock changed while this entry was being saved. Review stock and try again.'});
 if(e&&typeof e==='object'&&'code'in e&&e.code==='22003')throw invalid('quantity','The resulting stock quantity is too large.');
 throw e;
}
export async function receipt(tx:Tx,a:AuthorizedIdentity,key:string,action:'inventory.inward'|'inventory.outward'=INWARD){
 return tx<Receipt>('inventory_operation').where({actor_id:a.user.id,action_key:action,request_key:key}).first();
}
export async function originalScope(tx:Tx,a:AuthorizedIdentity,locationId:string,action:'inventory.inward'|'inventory.outward'=INWARD){
 try{return await resolveScope(a,action,locationId,'CURRENT_READ',tx);}
 catch(e){if(e instanceof ApiFault&&e.status===404)throw denied();throw e;}
}
export async function entryResult(tx:Tx,target:string,locationId:string,kind:'INWARD'|'OUTWARD'='INWARD'){
 const entry=await tx<Entry>('inventory_entry').where({id:target,location_id:locationId,kind}).first();
 if(!entry)throw absent();
 const lines=await tx<EntryLine>('inventory_entry_line').where({entry_id:target}).orderBy('id').select('sku_name','base_qty');
 return {entryRef:entry.id,numberDisplay:(kind==='INWARD'?'SI-':'SO-')+String(entry.number),confirmed:true as const,lines:lines.map(l=>({skuName:l.sku_name,baseQty:parse(()=>quantityText(quantityScaled(String(l.base_qty))))})),committedAt:entry.occurred_at.toISOString()};
}
export function logicalKey(entry:string,line:string,unit:string|null,kind:'INWARD'|'OUTWARD'='INWARD'){
 return createHash('sha256').update(JSON.stringify(['MANUAL_'+kind,entry,line,unit??'AGGREGATE',kind])).digest();
}
/** Installed by composition only when the actual inventory owner is delivered.
 * BE05 holds family/SKU write locks, serializing against stock product policy locks. */
export async function inventoryIdentityChangeChecker(familyId:string,_changedFields:readonly string[],tx:Tx):Promise<'CLEAR'|'BLOCKED'>{
 const movement=await tx('inventory_movement').whereIn('sku_id',skuRefsForStockIdentityGuard(familyId,tx)).first('id');
 return movement?'BLOCKED':'CLEAR';
}
async function clock(tx:Tx):Promise<Date>{const result=await tx.raw('SELECT clock_timestamp() AS now');return result.rows[0].now as Date;}

/** Candidate authoritative inward transaction. No API exposure until read, image staging and readiness are delivered. */
export class InventoryInwardService{
 private readonly auth:IdentityAuthService;
 private readonly env:Readonly<Record<string,string|undefined>>;
 private readonly photoReader:StageByteReader|undefined;
 constructor(auth:IdentityAuthService,env:Readonly<Record<string,string|undefined>>,photoReader?:StageByteReader){this.auth=auth;this.env=env;this.photoReader=photoReader;}
 async inward(req:Request,body:unknown){
  const x=parse(()=>parseInwardEntry(body)),keys=requireAdminKeys(this.env),digest=changeDigest(keys.operation,INWARD,null,x);
  const opts={actions:[INWARD],mutation:true,csrf:req.csrf};
  const stageIds=x.lines.flatMap(l=>l.newUnits.flatMap(u=>u.photoStageId?[u.photoStageId]:[])).sort();
  try{
   if(stageIds.length){
    // Check replay under the same scope and operation lock before looking at now-bound stages.
    // Filesystem I/O deliberately happens after the read transaction and before the write UoW.
    const pre=await this.auth.authorize(req.token,opts,async(tx,a)=>{
     const location=await inventoryInwardLocation(tx,a,x.locationId);
     await tx.raw('SELECT pg_advisory_xact_lock(hashtextextended(?,0))',['inventory|'+a.user.id+'|'+INWARD+'|'+x.requestKey]);
     const previous=await receipt(tx,a,x.requestKey);
     if(previous){await originalScope(tx,a,previous.location_id);if(previous.location_id!==location.id)throw denied();assertSamePayload(previous.payload_digest,digest);return {result:await entryResult(tx,previous.result_ref,previous.location_id)};}
     requireActions(a,PHOTO_UPLOAD);
     const rows=await tx<Stage>('inventory_photo').whereIn('id',stageIds).where({actor_id:a.user.id,location_id:location.id}).orderBy('id').select('*');
     const now=await clock(tx);
     if(rows.length!==stageIds.length||rows.some(r=>!usableInventoryStage(r,a.user.id,location.id,now)))throw stageFault();
     return {rows};
    });
    if(pre.result)return pre.result;
    if(!await verifyInventoryStageBytes(pre.rows!,this.photoReader))throw stageFault();
   }
   return await this.auth.authorize(req.token,opts,async(tx,a)=>{
   const location=await inventoryInwardLocation(tx,a,x.locationId);
   await tx.raw('SELECT pg_advisory_xact_lock(hashtextextended(?,0))',['inventory|'+a.user.id+'|'+INWARD+'|'+x.requestKey]);
   const previous=await receipt(tx,a,x.requestKey);
   if(previous){await originalScope(tx,a,previous.location_id);if(previous.location_id!==location.id)throw denied();assertSamePayload(previous.payload_digest,digest);return entryResult(tx,previous.result_ref,previous.location_id);}
   // Product owner acquires all family/SKU/unit locks in consistent order before stage and balance locks.
   const prepared=await prepareInventoryInward(a,x.lines,tx);
   const lines=x.lines.map((line,i)=>({line,product:prepared[i],...parse(()=>validateInwardLine(line,prepared[i],prepared[i].baseQty)),lineRef:randomUUID()}));
   const newUnits=lines.flatMap(l=>l.line.newUnits.map(unit=>({unit,product:l.product,lineRef:l.lineRef,id:randomUUID()})));
   const stages=stageIds;
   if(stages.length){
    requireActions(a,PHOTO_UPLOAD);
    const rows=await tx<Stage>('inventory_photo').whereIn('id',stages).orderBy('id').forUpdate().select('*');
    const now=await clock(tx);
    if(rows.length!==stages.length||rows.some(r=>!usableInventoryStage(r,a.user.id,location.id,now)))throw stageFault();
   }
   // Aggregate repeated lines exactly; no float arithmetic or per-line balance lock inversions.
   const deltas=new Map<string,bigint>();
   for(const line of lines){const key=line.line.skuId;deltas.set(key,(deltas.get(key)??0n)+parse(()=>quantityScaled(line.baseQty)));}
   const skuIds=[...deltas.keys()].sort();
   await tx('inventory_balance').insert(skuIds.map(skuId=>({location_id:location.id,sku_id:skuId,available_qty:'0'}))).onConflict(['location_id','sku_id']).ignore();
   const balances=await tx<Balance>('inventory_balance').where({location_id:location.id}).whereIn('sku_id',skuIds).orderBy('sku_id').forUpdate().select('*');
   if(balances.length!==skuIds.length)throw new ApiFault(503,{code:'STOCK_UNAVAILABLE',message:'Stock could not be checked. Try again later.'});
   const revisions=balances.map(b=>{
    const current=zero.test(String(b.available_qty))?0n:parse(()=>quantityScaled(String(b.available_qty)));
    return {b,qty:parse(()=>quantityText(current+deltas.get(b.sku_id)!)),version:nextVersion(String(b.version))};
   });
   // All serial keys first, then globally sorted IMEIs. Unique constraints are authoritative
   // across all locations, variants and states; errors never expose the existing location.
   const sorted=[...newUnits].sort((a,b)=>{
    const ka=a.product.familyId+'|'+a.unit.serialKey,kb=b.product.familyId+'|'+b.unit.serialKey;
    return ka<kb?-1:ka>kb?1:0;
   });
   if(sorted.length)await tx('inventory_unit').insert(sorted.map(u=>({id:u.id,sku_id:u.product.skuId,base_product_id:u.product.familyId,serial_display:u.unit.serial,state:'AVAILABLE',location_id:location.id})));
   const imeis=sorted.flatMap(u=>u.unit.imeis.map(imei=>({imei,unit_id:u.id}))).sort((a,b)=>a.imei<b.imei?-1:a.imei>b.imei?1:0);
   // Bound each statement below PostgreSQL's parameter limit while retaining one transaction and sorted lock order.
   for(let start=0;start<imeis.length;start+=1000)await tx('inventory_imei').insert(imeis.slice(start,start+1000));
   const bindings=sorted.flatMap(u=>u.unit.photoStageId?[{stage:u.unit.photoStageId,unit:u.id}]:[]);
   if(bindings.length){
    const bound=await clock(tx),values=bindings.map(()=> '(?::uuid,?::uuid)').join(',');
    const result=await tx.raw('UPDATE inventory_photo p SET unit_id=v.unit_id,bound_at=?::timestamptz,current=true FROM (VALUES '+values+') AS v(stage_id,unit_id) WHERE p.id=v.stage_id AND p.actor_id=?::uuid AND p.location_id=?::uuid AND p.unit_id IS NULL AND p.bound_at IS NULL AND p.delete_claimed_at IS NULL AND p.deleted_at IS NULL AND p.stored_at IS NOT NULL AND p.expires_at>?::timestamptz',[bound,...bindings.flatMap(b=>[b.stage,b.unit]),a.user.id,location.id,bound]);
    if(result.rowCount!==bindings.length)throw stageFault();
   }
   const values=revisions.map(()=> '(?::uuid,?::numeric,?::bigint,?::bigint)').join(',');
   const updated=await tx.raw('UPDATE inventory_balance b SET available_qty=v.qty,version=v.new_version FROM (VALUES '+values+') AS v(sku_id,qty,old_version,new_version) WHERE b.location_id=?::uuid AND b.sku_id=v.sku_id AND b.version=v.old_version',[...revisions.flatMap(r=>[r.b.sku_id,r.qty,r.b.version,r.version]),location.id]);
   if(updated.rowCount!==revisions.length)throw stale();
   const entry=randomUUID();
   await tx('inventory_entry').insert({id:entry,location_id:location.id,kind:'INWARD',reason:x.reason,actor_id:a.user.id});
   await tx('inventory_entry_line').insert(lines.map(l=>({id:l.lineRef,entry_id:entry,sku_id:l.line.skuId,unit_id:l.line.unitId,sku_name:l.product.skuName,unit_label:l.product.unitLabel,entered_qty:l.line.qty,base_qty:l.baseQty,numerator:l.product.numerator,denominator:l.product.denominator,family_version:l.product.familyVersion,sku_version:l.product.skuVersion})));
   const movements=lines.flatMap(l=>{
    const units=l.product.serialized?newUnits.filter(u=>u.lineRef===l.lineRef).map(u=>u.id):[null];
    return units.map(unit=>{const qty=unit?'1':l.baseQty;
     return {id:randomUUID(),logical_key:logicalKey(entry,l.lineRef,unit),source_kind:'MANUAL_INWARD',source_ref:entry,line_ref:l.lineRef,unit_id:unit,sku_id:l.line.skuId,location_id:location.id,base_qty:qty,available_delta:qty,from_state:null,to_state:unit?'AVAILABLE':null,reason:x.reason,actor_id:a.user.id,payload_digest:changeDigest(keys.operation,INWARD,entry,{lineRef:l.lineRef,unit,skuId:l.line.skuId,locationId:location.id,qty})};
    });
   });
   await tx('inventory_movement').insert(movements);
   await tx('inventory_audit').insert({id:randomUUID(),actor_id:a.user.id,action_key:INWARD,location_id:location.id,source_ref:entry,request_key:x.requestKey,safe_changes:JSON.stringify({lines:lines.length,units:newUnits.length,movements:movements.length,policyVersion:a.policyVersion})});
   await tx('inventory_operation').insert({actor_id:a.user.id,action_key:INWARD,request_key:x.requestKey,location_id:location.id,payload_digest:digest,result_ref:entry,result_version:'1'});
 noteWorkspaceChange(tx,location.id,'stock');
   return entryResult(tx,entry,location.id);
  });}catch(e){return mapStockWriteError(e);}
 }
 async operationStatus(req:Request,keyValue:unknown){
  const key=id(keyValue,'requestKey');
  return this.auth.authorize(req.token,{actions:[INWARD],interactive:true},async(tx,a)=>{
   const row=await receipt(tx,a,key);if(!row)throw absent();
   await originalScope(tx,a,row.location_id);
   return {state:'CONFIRMED' as const,resultRef:row.result_ref,resultVersion:String(row.result_version)};
  });
 }
}
