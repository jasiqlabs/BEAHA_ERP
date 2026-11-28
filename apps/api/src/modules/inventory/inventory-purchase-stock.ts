import {createHash,randomUUID} from 'node:crypto';
import {ApiFault} from '../../platform/http-fault.ts';
import {id,invalid,requireActions,nextVersion,stale,changeDigest,assertSamePayload} from '../identity/public.ts';
import type {AuthorizedIdentity,Tx} from '../identity/public.ts';
import {inventoryInwardLocation} from '../locations/public.ts';
import {prepareInventoryInward} from '../products/public.ts';
import {parse, mapStockWriteError} from './inventory-inward-service.ts';
import {parseInwardEntry,quantityScaled,quantityText,validateInwardLine} from './inventory-input.ts';
export type PurchaseStockLine={lineRef:string;skuId:string;unitId:string;qty:string;baseQty:string;skuVersion:string;familyVersion:string;newUnits?:readonly {serial:string;imeis:readonly string[]}[]};
export type PurchaseStockCommand={sourceRef:string;locationId:string;requestKey:string;lines:readonly PurchaseStockLine[]};
type Balance={location_id?:string;sku_id:string;available_qty:string;version:string};
type Journal={id:string;source_kind?:string;source_ref?:string;line_ref:string;sku_id:string;location_id:string;unit_id:string|null;base_qty:string;payload_digest:Buffer};
const action='purchases.complete';
const conflict=()=>new ApiFault(409,{code:'PURCHASE_STOCK_CONFLICT',message:'The purchase stock details have changed. Review the original purchase before posting.'});
const scaled=(s:string)=>/^0(?:\.0{1,6})?$/.test(s)?0n:parse(()=>quantityScaled(s));
/**
 * BE07 owner contract for the approved PURCHASE movement. No route or action
 * registration. Only a delivered, reviewed BE08 owner may call this with its
 * current authorized actor, SAME transaction, locked eligible purchase and
 * validated financial/registration policy. Caller owns completion/audit/receipt;
 * this function never starts or commits a transaction and never calls a provider.
 * Recheck location, current product identity and stock independently here.
 */
export async function addPurchaseStock(tx:Tx,a:AuthorizedIdentity,input:PurchaseStockCommand,operationKey:Buffer){
 requireActions(a,action);
 const sourceRef=id(input.sourceRef,'purchase'),x=parse(()=>parseInwardEntry({locationId:input.locationId,requestKey:input.requestKey,reason:'Purchase receipt',lines:input.lines.map(l=>({skuId:l.skuId,unitId:l.unitId,qty:l.qty,...(l.newUnits?{newUnits:l.newUnits}:{})}))}));
 const refs=input.lines.map(l=>id(l.lineRef,'lineRef'));
 if(new Set(refs).size!==refs.length)throw invalid('lines','Each purchase line must be distinct.');
 if(x.lines.some(l=>l.newUnits.some(u=>u.photoStageId)))throw invalid('photo','Use an approved purchase photo workflow.');
 const expected=input.lines.map(l=>({baseQty:parse(()=>quantityText(quantityScaled(l.baseQty))),skuVersion:l.skuVersion,familyVersion:l.familyVersion}));
 const payload={sourceRef,actorId:a.user.id,locationId:x.locationId,requestKey:x.requestKey,lines:x.lines.map((l,i)=>({...l,lineRef:refs[i],...expected[i]}))};
 const digest=changeDigest(operationKey,action,sourceRef,payload);
 try{
  const loc=await inventoryInwardLocation(tx,a,x.locationId,action);
  await tx.raw('SELECT pg_advisory_xact_lock(hashtextextended(?,0))',['inventory-purchase|'+sourceRef]);
  const previous=await tx<Journal>('inventory_movement').where({source_kind:'PURCHASE',source_ref:sourceRef}).orderBy('line_ref').orderBy('id').select('id','line_ref','sku_id','location_id','unit_id','base_qty','payload_digest');
  const result=(journal:Journal[],balances:Balance[],replayed:boolean)=>({replayed,lines:refs.map((lineRef,i)=>{const rows=journal.filter(r=>r.line_ref===lineRef),balance=balances.find(b=>b.sku_id===x.lines[i].skuId);if(!balance||!rows.length)throw conflict();return {lineRef,movementRefs:rows.map(r=>r.id),unitRefs:rows.flatMap(r=>r.unit_id?[r.unit_id]:[]),availableQty:parse(()=>quantityText(scaled(String(balance.available_qty)))),version:String(balance.version)};})});
  const skuIds=[...new Set(x.lines.map(l=>l.skuId))].sort();
  if(previous.length){
   if(previous.some(r=>r.location_id!==loc.id||!refs.includes(r.line_ref)))throw conflict();
   for(const row of previous)assertSamePayload(row.payload_digest,digest);
   for(const [i,line] of x.lines.entries()){
    const rows=previous.filter(r=>r.line_ref===refs[i]),count=line.newUnits.length;
    if(rows.length!==(count||1)||rows.some(r=>r.sku_id!==line.skuId||Boolean(r.unit_id)!==Boolean(count))||rows.reduce((n,r)=>n+scaled(String(r.base_qty)),0n)!==scaled(expected[i].baseQty))throw conflict();
   }
   const balances=await tx<Balance>('inventory_balance').where({location_id:loc.id}).whereIn('sku_id',skuIds).orderBy('sku_id').forShare().select('sku_id','available_qty','version');
   return result(previous,balances,true);
  }
  const products=await prepareInventoryInward(a,x.lines,tx,action);
  const lines=x.lines.map((line,i)=>{const p=products[i],v=expected[i];if(p.skuVersion!==v.skuVersion||p.familyVersion!==v.familyVersion||p.baseQty!==v.baseQty)throw conflict();return {line,product:p,lineRef:refs[i],...parse(()=>validateInwardLine(line,p,p.baseQty))};});
  const deltas=new Map<string,bigint>(),seenSerials=new Set<string>();
  const units=lines.flatMap(l=>l.line.newUnits.map(u=>{const identity=l.product.familyId+'|'+u.serialKey;if(seenSerials.has(identity))throw new ApiFault(409,{code:'DUPLICATE_SERIAL',field:'serial',message:'This serial number is already included.'});seenSerials.add(identity);return {id:randomUUID(),lineRef:l.lineRef,product:l.product,unit:u};}));
  for(const l of lines)deltas.set(l.line.skuId,(deltas.get(l.line.skuId)??0n)+scaled(l.baseQty));
  await tx('inventory_balance').insert(skuIds.map(skuId=>({location_id:loc.id,sku_id:skuId,available_qty:'0'}))).onConflict(['location_id','sku_id']).ignore();
  const balances=await tx<Balance>('inventory_balance').where({location_id:loc.id}).whereIn('sku_id',skuIds).orderBy('sku_id').forUpdate().select('sku_id','available_qty','version');
  if(balances.length!==skuIds.length)throw conflict();
  const revisions=balances.map(b=>({old:b,sku_id:b.sku_id,available_qty:parse(()=>quantityText(scaled(String(b.available_qty))+deltas.get(b.sku_id)!)),version:nextVersion(String(b.version))}));
  units.sort((u,v)=>{const a=u.product.familyId+'|'+u.unit.serialKey,b=v.product.familyId+'|'+v.unit.serialKey;return a<b?-1:a>b?1:0;});
  if(units.length)await tx('inventory_unit').insert(units.map(u=>({id:u.id,sku_id:u.product.skuId,base_product_id:u.product.familyId,serial_display:u.unit.serial,state:'AVAILABLE',location_id:loc.id})));
  const imeis=units.flatMap(u=>u.unit.imeis.map(imei=>({imei,unit_id:u.id}))).sort((u,v)=>u.imei<v.imei?-1:u.imei>v.imei?1:0);
  for(let i=0;i<imeis.length;i+=1000)await tx('inventory_imei').insert(imeis.slice(i,i+1000));
  const values=revisions.map(()=> '(?::uuid,?::numeric,?::bigint,?::bigint)').join(',');
  const updated=await tx.raw('UPDATE inventory_balance b SET available_qty=v.qty,version=v.new_version FROM (VALUES '+values+') AS v(sku_id,qty,old_version,new_version) WHERE b.location_id=?::uuid AND b.sku_id=v.sku_id AND b.version=v.old_version',[...revisions.flatMap(r=>[r.sku_id,r.available_qty,r.old.version,r.version]),loc.id]);
  if(updated.rowCount!==revisions.length)throw stale();
  const journal=lines.flatMap(l=>(l.product.serialized?units.filter(u=>u.lineRef===l.lineRef).map(u=>u.id):[null]).map(unit=>{const qty=unit?'1':l.baseQty;return {id:randomUUID(),logical_key:createHash('sha256').update(JSON.stringify(['PURCHASE',sourceRef,l.lineRef,unit??'AGGREGATE','INWARD'])).digest(),source_kind:'PURCHASE',source_ref:sourceRef,line_ref:l.lineRef,unit_id:unit,sku_id:l.line.skuId,location_id:loc.id,base_qty:qty,available_delta:qty,from_state:null,to_state:unit?'AVAILABLE':null,reason:x.reason,actor_id:a.user.id,payload_digest:digest};}));
  await tx('inventory_movement').insert(journal);
  return result(journal,revisions,false);
 }catch(e){if(e&&typeof e==='object'&&'code'in e&&e.code==='23505'&&'constraint'in e&&(e.constraint==='inventory_movement_identity'||e.constraint==='inventory_logical_key_unique'))throw conflict();return mapStockWriteError(e);}
}
