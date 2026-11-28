import {createHash,randomUUID} from 'node:crypto';
import {ApiFault} from '../../platform/http-fault.ts';
import {assertSamePayload,changeDigest,invalid,nextVersion,stale} from '../identity/public.ts';
import type {Tx,AuthorizedIdentity} from '../identity/public.ts';
import {getSkuIdentity} from '../products/public.ts';
import {quantityScaled,quantityText} from './inventory-input.ts';
import {parse} from './inventory-inward-service.ts';
type Leg='STN_DISPATCH'|'STN_RECEIPT';
type Transfer={sourceRef:string;lineRef:string;skuId:string;skuVersion:string;sourceLocationId:string;destinationLocationId:string;baseQty:string;reason:string;leg:Leg};
type Movement={id:string;source_kind:Leg;source_ref:string;line_ref:string;sku_id:string;location_id:string;base_qty:string;available_delta:string;reason:string;payload_digest:Buffer};
const conflict=()=>new ApiFault(409,{code:'TRANSFER_STOCK_CONFLICT',message:'The matching stock transfer movement is unavailable or has changed.'});
const insufficient=()=>new ApiFault(409,{code:'INSUFFICIENT_STOCK',message:'Not enough available stock for this transfer.'});
function scaled(v:string){return /^0(?:\.0{1,6})?$/.test(v)?0n:parse(()=>quantityScaled(v));}
function payload(x:Transfer,leg:Leg,reason:string){return {sourceRef:x.sourceRef,lineRef:x.lineRef,skuId:x.skuId,skuVersion:x.skuVersion,sourceLocationId:x.sourceLocationId,destinationLocationId:x.destinationLocationId,baseQty:parse(()=>quantityText(quantityScaled(x.baseQty))),leg,reason};}
function digest(key:Buffer,x:Transfer,leg:Leg,reason:string){return changeDigest(key,'inventory.aggregate_transfer',x.sourceRef,payload(x,leg,reason));}
/**
 * Inventory-private owner transition primitive. Not exported through the public facade or HTTP.
 * A future delivered STN owner must supply its actual authorized current actor, scoped leg,
 * sorted location and source-document locks and current source eligibility in the SAME Tx.
 * This helper does not grant scope or commit a transaction, and is not a standalone STN flow.
 * The caller's source audit/receipt and both owner effects must commit together.
 */
export async function applyAggregateTransferLeg(tx:Tx,a:AuthorizedIdentity,x:Transfer,key:Buffer){
 if(x.leg!=='STN_DISPATCH'&&x.leg!=='STN_RECEIPT'||x.sourceLocationId===x.destinationLocationId)throw conflict();
 if(!x.reason.trim()||x.reason!==x.reason.trim()||[...x.reason].length>500)throw invalid('reason','Enter a valid stock movement reason.');
 const qty=parse(()=>quantityText(quantityScaled(x.baseQty))),delta=scaled(qty),locationId=x.leg==='STN_DISPATCH'?x.sourceLocationId:x.destinationLocationId;
 await tx.raw('SELECT pg_advisory_xact_lock(hashtextextended(?,0))',['inventory-transfer|'+x.sourceRef+'|'+x.lineRef]);
 const rows=await tx<Movement>('inventory_movement').where({source_ref:x.sourceRef,line_ref:x.lineRef}).whereIn('source_kind',['STN_DISPATCH','STN_RECEIPT']).whereNull('unit_id').select('id','source_kind','sku_id','location_id','base_qty','available_delta','reason','payload_digest');
 const prior=rows.find(r=>r.source_kind===x.leg);
 if(prior){if(prior.sku_id!==x.skuId||prior.location_id!==locationId||scaled(String(prior.base_qty))!==delta)throw conflict();assertSamePayload(prior.payload_digest,digest(key,x,x.leg,x.reason));return {movementRef:prior.id,replayed:true as const};}
 if(x.leg==='STN_RECEIPT'){
  const dispatched=rows.find(r=>r.source_kind==='STN_DISPATCH');
  if(!dispatched||dispatched.sku_id!==x.skuId||dispatched.location_id!==x.sourceLocationId||scaled(String(dispatched.base_qty))!==delta)throw conflict();
  assertSamePayload(dispatched.payload_digest,digest(key,x,'STN_DISPATCH',dispatched.reason));
 }else if(rows.length)throw conflict();
 const identity=await getSkuIdentity(x.skuId,tx);
 if(!identity.active||identity.kind!=='GOODS'||identity.serialized||identity.skuVersion!==x.skuVersion)throw conflict();
 if(x.leg==='STN_RECEIPT')await tx('inventory_balance').insert({location_id:locationId,sku_id:x.skuId,available_qty:'0'}).onConflict(['location_id','sku_id']).ignore();
 const balance=await tx('inventory_balance').where({location_id:locationId,sku_id:x.skuId}).forUpdate().first('available_qty','version');
 if(!balance)throw insufficient();
 const current=scaled(String(balance.available_qty)),next=x.leg==='STN_DISPATCH'?current-delta:current+delta;
 if(next<0n)throw insufficient();
 const amount=parse(()=>quantityText(next)),version=nextVersion(String(balance.version));
 if(await tx('inventory_balance').where({location_id:locationId,sku_id:x.skuId,version:balance.version}).update({available_qty:amount,version})!==1)throw stale();
 const movementRef=randomUUID();
 await tx('inventory_movement').insert({id:movementRef,logical_key:createHash('sha256').update(JSON.stringify([x.leg,x.sourceRef,x.lineRef,'AGGREGATE',x.leg])).digest(),source_kind:x.leg,source_ref:x.sourceRef,line_ref:x.lineRef,unit_id:null,sku_id:x.skuId,location_id:locationId,base_qty:qty,available_delta:x.leg==='STN_DISPATCH'?'-'+qty:qty,from_state:null,to_state:null,reason:x.reason,actor_id:a.user.id,payload_digest:digest(key,x,x.leg,x.reason)});
 return {movementRef,replayed:false as const};
}
/** Inventory-private reconciliation; caller must already own authorized SKU/location projection. */
export async function retainedUnavailableQuantity(tx:Tx,skuId:string,locationId:string,serialized:boolean){
 if(serialized){const row=await tx('inventory_unit').where({sku_id:skuId,location_id:locationId,state:'UNAVAILABLE',unavailable_reason:'DAMAGED_RETURN'}).count('* as qty').first();return parse(()=>quantityText(BigInt(String(row?.qty??'0'))*1000000n));}
 const row=await tx('inventory_movement').where({sku_id:skuId,location_id:locationId,source_kind:'SALES_RETURN',available_delta:'0'}).whereNull('unit_id').sum('base_qty as qty').first();
 return parse(()=>quantityText(scaled(String(row?.qty??'0'))));
}
