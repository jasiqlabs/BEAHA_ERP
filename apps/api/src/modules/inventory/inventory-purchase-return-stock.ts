import {createHash,randomUUID} from 'node:crypto';
import {denied,id,invalid,requireActions,nextVersion,changeDigest} from '../identity/public.ts';
import type {AuthorizedIdentity,Tx} from '../identity/public.ts';
import {resolveScope} from '../locations/public.ts';
import {ApiFault} from '../../platform/http-fault.ts';
import {parse,mapStockWriteError} from './inventory-inward-service.ts';
import {quantityScaled,quantityText} from './inventory-input.ts';
export type PurchaseReturnStockLine={lineRef:string;sourceLineRef:string;skuId:string;kind:'GOODS'|'SERVICE';serialized:boolean;baseQty:string;unitRef:string|null};
export type PurchaseReturnStockCommand={returnRef:string;originalPurchaseRef:string;locationId:string;lines:readonly PurchaseReturnStockLine[]};
type Journal={line_ref:string;sku_id:string;unit_id:string|null;base_qty:string;available_delta:string;from_state:string|null;to_state:string|null};
type JournalQuery=Journal&{source_kind:string;source_ref:string;location_id:string};
type Balance={location_id:string;sku_id:string;available_qty:string;version:string};
type Unit={id:string;sku_id:string;location_id:string;state:string;version:string};
const action='purchase_returns.complete';
const conflict=()=>new ApiFault(409,{code:'RETURN_STOCK_CONFLICT',field:'lines',message:'The available stock or original physical items have changed. Refresh and review the purchase return.'});
const scaled=(v:string)=>/^0(?:\.0{1,6})?$/.test(v)?0n:parse(()=>quantityScaled(v));
function normalize(raw:readonly PurchaseReturnStockLine[]){
 if(!Array.isArray(raw)||!raw.length||raw.length>600)throw invalid('lines','Review the selected original purchase items.');
 const lineIds=new Set<string>(),unitIds=new Set<string>(),sources=new Map<string,{skuId:string;kind:PurchaseReturnStockLine['kind'];serialized:boolean;qty:bigint}>();
 const lines=raw.map((l:PurchaseReturnStockLine)=>{
  const lineRef=id(l.lineRef,'lineRef'),sourceLineRef=id(l.sourceLineRef,'sourceLineRef'),skuId=id(l.skuId,'skuId'),n=parse(()=>quantityScaled(l.baseQty)),unitRef=l.unitRef===null?null:id(l.unitRef,'unitRef');
  if(lineIds.has(lineRef)||typeof l.serialized!=='boolean'||l.kind!=='GOODS'&&l.kind!=='SERVICE'||l.kind==='SERVICE'&&l.serialized||(l.serialized?unitRef===null||n!==1000000n:unitRef!==null))throw invalid('lines','Review the original item and quantity.');
  lineIds.add(lineRef);if(unitRef!==null){if(unitIds.has(unitRef)||unitIds.size>=500)throw invalid('lines','Select each eligible physical item only once.');unitIds.add(unitRef);}
  const old=sources.get(sourceLineRef);if(old&&(old.skuId!==skuId||old.kind!==l.kind||old.serialized!==l.serialized||!l.serialized))throw conflict();
  const qty=(old?.qty??0n)+n;parse(()=>quantityText(qty));sources.set(sourceLineRef,{skuId,kind:l.kind,serialized:l.serialized,qty});
  return {...l,lineRef,sourceLineRef,skuId,unitRef,baseQty:quantityText(n)};
 });
 if(sources.size>100)throw invalid('lines','Select no more than 100 original purchase items.');
 return {lines,sources};
}
/** BE07 owns deduction. BE17 caller holds the exclusive original BE08 purchase
 * lock and has checked cumulative prior returns and protected policy. This
 * participant independently checks original acquisition, then locks and
 * rechecks current balances/units; no transaction is opened or committed here.
 * Existing inventory state SUPPLIER_RETURN prevents reuse of the same unit. */
export async function removePurchaseReturnStock(tx:Tx,a:AuthorizedIdentity,input:PurchaseReturnStockCommand,key:Buffer){
 requireActions(a,'purchase_returns.view','purchase_returns.lookup','purchase_returns.quote',action,'purchases.cost_view');
 const locationId=id(input.locationId,'locationId'),returnRef=id(input.returnRef,'returnRef'),purchaseRef=id(input.originalPurchaseRef,'originalPurchaseRef');
 if(!Buffer.isBuffer(key)||key.length<32||returnRef===purchaseRef)throw invalid('lines','Review the original purchase return.');
 const scope=await resolveScope(a,action,locationId,'ACTIVE_WRITE',tx);if(scope.id!==locationId||scope.type!=='BRANCH'&&scope.type!=='WAREHOUSE')throw denied();
 const x=normalize(input.lines),goods=x.lines.filter(l=>l.kind==='GOODS');
 if(!goods.length)return {lines:x.lines.map(l=>({lineRef:l.lineRef,movementRefs:[] as string[]}))};
 const sourceIds=[...new Set(goods.map(l=>l.sourceLineRef))].sort(),physical=new Map(goods.filter(l=>l.unitRef!==null).map(l=>[l.unitRef!,l]));
 const deltas=new Map<string,bigint>();for(const l of goods){const n=(deltas.get(l.skuId)??0n)+scaled(l.baseQty);parse(()=>quantityText(n));deltas.set(l.skuId,n);}
 const skuIds=[...deltas.keys()].sort(),unitIds=[...physical.keys()].sort();
 try{
  if(await tx('inventory_movement').where({source_kind:'PURCHASE_RETURN',source_ref:returnRef}).first('id'))throw conflict();
  const original=await tx<JournalQuery>('inventory_movement').where({source_kind:'PURCHASE',source_ref:purchaseRef,location_id:locationId}).whereIn('line_ref',sourceIds).orderBy('line_ref').orderBy('unit_id').select('line_ref','sku_id','unit_id','base_qty','available_delta','from_state','to_state').limit(601);
  if(original.length>600)throw conflict();
  const byLine=new Map<string,Journal[]>();for(const m of original){const rows=byLine.get(m.line_ref)??[];rows.push(m);byLine.set(m.line_ref,rows);}
  for(const sourceId of sourceIds){const fact=x.sources.get(sourceId)!,rows=byLine.get(sourceId)??[];
   if(!rows.length||rows.some(m=>m.sku_id!==fact.skuId||scaled(String(m.available_delta))!==scaled(String(m.base_qty))))throw conflict();
   if(fact.serialized){const ids=new Set(rows.map(m=>m.unit_id));if(ids.size!==rows.length||ids.has(null)||rows.some(m=>scaled(String(m.base_qty))!==1000000n||m.from_state!==null||m.to_state!=='AVAILABLE')||goods.some(l=>l.sourceLineRef===sourceId&&!ids.has(l.unitRef)))throw conflict();}
   else if(rows.length!==1||rows[0]!.unit_id!==null||rows[0]!.from_state!==null||rows[0]!.to_state!==null||scaled(String(rows[0]!.base_qty))<fact.qty)throw conflict();
  }
  const balances=await tx<Balance>('inventory_balance').where({location_id:locationId}).whereIn('sku_id',skuIds).orderBy('sku_id').forUpdate().select('sku_id','available_qty','version');
  if(balances.length!==skuIds.length||balances.some(b=>!deltas.has(b.sku_id)))throw conflict();
  const revisions=balances.map(b=>{const current=scaled(String(b.available_qty)),delta=deltas.get(b.sku_id)!;if(current<delta)throw conflict();return {b,qty:parse(()=>quantityText(current-delta)),delta:quantityText(delta),version:nextVersion(String(b.version))};});
  const units=unitIds.length?await tx<Unit>('inventory_unit').whereIn('id',unitIds).orderBy('id').forUpdate().select('id','sku_id','location_id','state','version'):[];
  if(units.length!==unitIds.length||units.some(u=>u.state!=='AVAILABLE'||u.location_id!==locationId||u.sku_id!==physical.get(u.id)?.skuId))throw conflict();
  const movements=goods.map(l=>({id:randomUUID(),logical_key:createHash('sha256').update(JSON.stringify(['PURCHASE_RETURN',returnRef,l.lineRef,l.unitRef??'AGGREGATE'])).digest(),source_kind:'PURCHASE_RETURN',source_ref:returnRef,line_ref:l.lineRef,unit_id:l.unitRef,sku_id:l.skuId,location_id:locationId,base_qty:l.baseQty,available_delta:'-'+l.baseQty,from_state:l.unitRef?'AVAILABLE':null,to_state:l.unitRef?'UNAVAILABLE':null,reason:'Purchase return to supplier',actor_id:a.user.id,payload_digest:changeDigest(key,action,returnRef,{originalPurchaseRef:purchaseRef,sourceLineRef:l.sourceLineRef,lineRef:l.lineRef,skuId:l.skuId,locationId,unitRef:l.unitRef,baseQty:l.baseQty})}));
  if(units.length){const values=units.map(()=> '(?::uuid,?::uuid,?::bigint,?::bigint)').join(',');const changed=await tx.raw("UPDATE inventory_unit u SET state='UNAVAILABLE',unavailable_reason='SUPPLIER_RETURN',version=v.new_version,updated_at=clock_timestamp() FROM (VALUES "+values+") AS v(id,sku_id,old_version,new_version) WHERE u.id=v.id AND u.sku_id=v.sku_id AND u.location_id=?::uuid AND u.state='AVAILABLE' AND u.version=v.old_version",[...units.flatMap(u=>[u.id,u.sku_id,String(u.version),nextVersion(String(u.version))]),locationId]);if(changed.rowCount!==units.length)throw conflict();}
  const values=revisions.map(()=> '(?::uuid,?::numeric,?::numeric,?::bigint,?::bigint)').join(',');
  const changed=await tx.raw('UPDATE inventory_balance b SET available_qty=v.qty,version=v.new_version FROM (VALUES '+values+') AS v(sku_id,qty,delta,old_version,new_version) WHERE b.location_id=?::uuid AND b.sku_id=v.sku_id AND b.version=v.old_version AND b.available_qty>=v.delta',[...revisions.flatMap(v=>[v.b.sku_id,v.qty,v.delta,String(v.b.version),v.version]),locationId]);
  if(changed.rowCount!==revisions.length)throw conflict();
  await tx('inventory_movement').insert(movements);
  const byRef=new Map(movements.map(m=>[m.line_ref,m.id]));
  return {lines:x.lines.map(l=>({lineRef:l.lineRef,movementRefs:byRef.has(l.lineRef)?[byRef.get(l.lineRef)!]:[]}))};
 }catch(e){if(e&&typeof e==='object'&&'code'in e&&e.code==='23505'&&'constraint'in e&&['inventory_movement_identity','inventory_logical_key_unique'].includes(String(e.constraint)))throw conflict();return mapStockWriteError(e);}
}
