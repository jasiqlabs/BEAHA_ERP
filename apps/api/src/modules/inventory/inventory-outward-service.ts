import {noteWorkspaceChange} from '../../platform/workspace-changes.ts';
import {randomUUID} from 'node:crypto';
import {ApiFault} from '../../platform/http-fault.ts';
import {absent,denied,id,stale,nextVersion,requireAdminKeys,changeDigest,assertSamePayload} from '../identity/public.ts';
import type {IdentityAuthService} from '../identity/public.ts';
import {inventoryInwardLocation} from '../locations/public.ts';
import {prepareInventoryInward} from '../products/public.ts';
import {parseOutwardEntry,quantityScaled,quantityText,validateOutwardLine} from './inventory-input.ts';
import {entryResult,logicalKey,originalScope,parse,receipt} from './inventory-inward-service.ts';
export const OUTWARD='inventory.outward';
type Request={token:unknown;csrf?:unknown};
type Balance={location_id:string;sku_id:string;available_qty:string;version:string};
type Physical={id:string;sku_id:string;state:string;location_id:string|null;version:string};
const insufficient=()=>new ApiFault(409,{code:'INSUFFICIENT_STOCK',field:'quantity',message:'Not enough available stock. Refresh stock and review the quantities.'});
const unavailable=()=>new ApiFault(409,{code:'STOCK_UNIT_UNAVAILABLE',field:'selectedUnitIds',message:'One or more selected physical units are unavailable. Refresh the selection.'});
const zero=/^0(?:\.0{1,6})?$/;
/** Manual outward only. One transaction, no future source owner or arbitrary state change. */
export class InventoryOutwardService{
 private readonly auth:IdentityAuthService;
 private readonly env:Readonly<Record<string,string|undefined>>;
 constructor(auth:IdentityAuthService,env:Readonly<Record<string,string|undefined>>){this.auth=auth;this.env=env;}
 async outward(req:Request,body:unknown){
  const x=parse(()=>parseOutwardEntry(body)),keys=requireAdminKeys(this.env),digest=changeDigest(keys.operation,OUTWARD,null,x);
  try{return await this.auth.authorize(req.token,{actions:[OUTWARD],mutation:true,csrf:req.csrf},async(tx,a)=>{
   const loc=await inventoryInwardLocation(tx,a,x.locationId,OUTWARD);
   await tx.raw('SELECT pg_advisory_xact_lock(hashtextextended(?,0))',['inventory|'+a.user.id+'|'+OUTWARD+'|'+x.requestKey]);
   const previous=await receipt(tx,a,x.requestKey,OUTWARD);
   if(previous){await originalScope(tx,a,previous.location_id,OUTWARD);if(previous.location_id!==loc.id)throw denied();assertSamePayload(previous.payload_digest,digest);return entryResult(tx,previous.result_ref,loc.id,'OUTWARD');}
   const prepared=await prepareInventoryInward(a,x.lines,tx,OUTWARD);
   const lines=x.lines.map((line,i)=>({line,product:prepared[i],baseQty:parse(()=>validateOutwardLine(line,prepared[i],prepared[i].baseQty)),lineRef:randomUUID()}));
   const deltas=new Map<string,bigint>(),selected=new Map<string,string>();
   for(const l of lines){deltas.set(l.line.skuId,(deltas.get(l.line.skuId)??0n)+parse(()=>quantityScaled(l.baseQty)));for(const u of l.line.selectedUnitIds)selected.set(u,l.line.skuId);}
   // No absent balance insert for outward; absence means no available stock.
   const skuIds=[...deltas.keys()].sort();
   const balances=await tx<Balance>('inventory_balance').where({location_id:loc.id}).whereIn('sku_id',skuIds).orderBy('sku_id').forUpdate().select('sku_id','available_qty','version');
   if(balances.length!==skuIds.length)throw insufficient();
   const revisions=balances.map(b=>{const current=zero.test(String(b.available_qty))?0n:parse(()=>quantityScaled(String(b.available_qty))),delta=deltas.get(b.sku_id)!;if(current<delta)throw insufficient();return {b,qty:parse(()=>quantityText(current-delta)),version:nextVersion(String(b.version))};});
   const ids=[...selected.keys()].sort();
   const units=ids.length?await tx<Physical>('inventory_unit').where({location_id:loc.id,state:'AVAILABLE'}).whereIn('id',ids).orderBy('id').forUpdate().select('id','sku_id','state','location_id','version'):[];
   if(units.length!==ids.length||units.some(u=>u.state!=='AVAILABLE'||u.location_id!==loc.id||u.sku_id!==selected.get(u.id)))throw unavailable();
   if(units.length){
    const values=units.map(()=> '(?::uuid,?::uuid,?::bigint,?::bigint)').join(',');
    const changed=await tx.raw("UPDATE inventory_unit u SET state='UNAVAILABLE',unavailable_reason='MANUAL_REMOVAL',version=v.new_version,updated_at=clock_timestamp() FROM (VALUES "+values+") AS v(id,sku_id,old_version,new_version) WHERE u.id=v.id AND u.sku_id=v.sku_id AND u.location_id=?::uuid AND u.state='AVAILABLE' AND u.version=v.old_version",[...units.flatMap(u=>[u.id,u.sku_id,u.version,nextVersion(String(u.version))]),loc.id]);
    if(changed.rowCount!==units.length)throw unavailable();
   }
   const values=revisions.map(()=> '(?::uuid,?::numeric,?::numeric,?::bigint,?::bigint)').join(',');
   const changed=await tx.raw('UPDATE inventory_balance b SET available_qty=v.qty,version=v.new_version FROM (VALUES '+values+') AS v(sku_id,qty,delta,old_version,new_version) WHERE b.location_id=?::uuid AND b.sku_id=v.sku_id AND b.version=v.old_version AND b.available_qty>=v.delta',[...revisions.flatMap(r=>[r.b.sku_id,r.qty,parse(()=>quantityText(deltas.get(r.b.sku_id)!)),r.b.version,r.version]),loc.id]);
   if(changed.rowCount!==revisions.length)throw stale();
   const entry=randomUUID();
   await tx('inventory_entry').insert({id:entry,location_id:loc.id,kind:'OUTWARD',reason:x.reason,actor_id:a.user.id});
   await tx('inventory_entry_line').insert(lines.map(l=>({id:l.lineRef,entry_id:entry,sku_id:l.line.skuId,unit_id:l.line.unitId,sku_name:l.product.skuName,unit_label:l.product.unitLabel,entered_qty:l.line.qty,base_qty:l.baseQty,numerator:l.product.numerator,denominator:l.product.denominator,family_version:l.product.familyVersion,sku_version:l.product.skuVersion})));
   const movements=lines.flatMap(l=>(l.product.serialized?l.line.selectedUnitIds:[null]).map(unit=>{const qty=unit?'1':l.baseQty;return {id:randomUUID(),logical_key:logicalKey(entry,l.lineRef,unit,'OUTWARD'),source_kind:'MANUAL_OUTWARD',source_ref:entry,line_ref:l.lineRef,unit_id:unit,sku_id:l.line.skuId,location_id:loc.id,base_qty:qty,available_delta:'-'+qty,from_state:unit?'AVAILABLE':null,to_state:unit?'UNAVAILABLE':null,reason:x.reason,actor_id:a.user.id,payload_digest:changeDigest(keys.operation,OUTWARD,entry,{lineRef:l.lineRef,unit,skuId:l.line.skuId,locationId:loc.id,qty})};}));
   await tx('inventory_movement').insert(movements);
   await tx('inventory_audit').insert({id:randomUUID(),actor_id:a.user.id,action_key:OUTWARD,location_id:loc.id,source_ref:entry,request_key:x.requestKey,safe_changes:JSON.stringify({lines:lines.length,units:units.length,movements:movements.length,policyVersion:a.policyVersion})});
   await tx('inventory_operation').insert({actor_id:a.user.id,action_key:OUTWARD,request_key:x.requestKey,location_id:loc.id,payload_digest:digest,result_ref:entry,result_version:'1'});
 noteWorkspaceChange(tx,loc.id,'stock');
   return entryResult(tx,entry,loc.id,'OUTWARD');
  });}catch(e){if(e&&typeof e==='object'&&'code'in e&&(e.code==='40001'||e.code==='40P01'))throw new ApiFault(409,{code:'STOCK_RETRY',message:'Stock changed while this entry was being saved. Refresh and review stock.'});throw e;}
 }
 async operationStatus(req:Request,keyValue:unknown){
  const key=id(keyValue,'requestKey');
  return this.auth.authorize(req.token,{actions:[OUTWARD],interactive:true},async(tx,a)=>{
   const row=await receipt(tx,a,key,OUTWARD);if(!row)throw absent();await originalScope(tx,a,row.location_id,OUTWARD);
   return {state:'CONFIRMED' as const,resultRef:row.result_ref,resultVersion:String(row.result_version)};
  });
 }
}
