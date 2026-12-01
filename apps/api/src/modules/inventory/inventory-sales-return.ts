import {createHash,randomUUID} from 'node:crypto';
import {denied,id,invalid,requireActions,nextVersion,changeDigest,stale} from '../identity/public.ts';
import type {AuthorizedIdentity,Tx} from '../identity/public.ts';
import {resolveScope} from '../locations/public.ts';
import {ApiFault} from '../../platform/http-fault.ts';
import {parse,mapStockWriteError} from './inventory-inward-service.ts';
import {quantityScaled,quantityText} from './inventory-input.ts';

export type SalesReturnStockLine={lineRef:string;sourceLineRef:string;skuId:string;kind:'GOODS'|'SERVICE';serialized:boolean;baseQty:string;unitRef:string|null;condition:'RESALABLE'|'NON_RESALABLE'|'NOT_APPLICABLE'};
export type SalesReturnStockCommand={returnRef:string;originalSaleRef:string;branchId:string;lines:readonly SalesReturnStockLine[]};
type Journal={line_ref:string;sku_id:string;unit_id:string|null;base_qty:string;available_delta:string;from_state:string|null;to_state:string|null};
type JournalQuery=Journal&{source_kind:string;source_ref:string;location_id:string};
type Balance={location_id:string;sku_id:string;available_qty:string;version:string};
type Unit={id:string;sku_id:string;location_id:string;state:string;sold_sale_ref:string|null;sold_line_ref:string|null;version:string};
const action='sales_returns.complete';
const conflict=()=>new ApiFault(409,{code:'RETURN_STOCK_CONFLICT',field:'lines',message:'The original stock or selected physical items have changed. Review the return again.'});
const scaled=(s:string)=>/^0(?:\.0{1,6})?$/.test(s)?0n:parse(()=>quantityScaled(s));
function normalize(lines:readonly SalesReturnStockLine[]){
 if(!Array.isArray(lines)||!lines.length||lines.length>500)throw invalid('lines','Review between 1 and 500 return stock lines.');
 const lineIds=new Set<string>(),unitIds=new Set<string>(),sources=new Map<string,{skuId:string;kind:SalesReturnStockLine['kind'];serialized:boolean;qty:bigint}>();
 const result=lines.map((l:SalesReturnStockLine)=>{
  const lineRef=id(l.lineRef,'lineRef'),sourceLineRef=id(l.sourceLineRef,'sourceLineRef'),skuId=id(l.skuId,'skuId'),n=parse(()=>quantityScaled(l.baseQty)),unitRef=l.unitRef===null?null:id(l.unitRef,'unitRef');
  if(lineIds.has(lineRef)||typeof l.serialized!=='boolean'||(l.kind!=='GOODS'&&l.kind!=='SERVICE'))throw invalid('lines','Review distinct original return lines.');lineIds.add(lineRef);
  if(l.kind==='SERVICE'?l.serialized||unitRef!==null||l.condition!=='NOT_APPLICABLE':!['RESALABLE','NON_RESALABLE'].includes(l.condition)||(l.serialized?unitRef===null||n!==1000000n:unitRef!==null))throw invalid('lines','Review the quantity and condition of the original item.');
  if(unitRef!==null){if(unitIds.has(unitRef))throw invalid('lines','A physical item can be returned only once.');unitIds.add(unitRef);}
  const old=sources.get(sourceLineRef);if(old&&(old.skuId!==skuId||old.kind!==l.kind||old.serialized!==l.serialized))throw conflict();
  const qty=(old?.qty??0n)+n;parse(()=>quantityText(qty));sources.set(sourceLineRef,{skuId,kind:l.kind,serialized:l.serialized,qty});
  return {...l,lineRef,sourceLineRef,skuId,unitRef,baseQty:quantityText(n)};
 });
 if(sources.size>100)throw invalid('lines','Select no more than 100 original invoice items.');
 return {lines:result,sources};
}
/** BE07 owns this transition. BE16 must first hold the current identity/location
 * and exclusive original-sale guard, enforce cumulative eligibility and verified
 * financial policy, and lock/post any authorized wallet credit. This command
 * uses that same transaction; it never starts/commits one or exposes an HTTP route.
 * Historical SALE journal and current unit lineage are independently checked here;
 * no active-catalog requirement, no new unit, no foreign persistence write. */
export async function returnUnits(tx:Tx,a:AuthorizedIdentity,input:SalesReturnStockCommand,key:Buffer){
 requireActions(a,'sales_returns.view','sales_returns.lookup','sales_returns.quote',action);
 const branchId=id(input.branchId,'branchId'),returnRef=id(input.returnRef,'returnRef'),saleRef=id(input.originalSaleRef,'originalSaleRef');
 if(key.length<32||returnRef===saleRef)throw invalid('lines','Review the original return request.');
 const scope=await resolveScope(a,action,branchId,'ACTIVE_WRITE',tx);if(scope.type!=='BRANCH'||scope.id!==branchId)throw denied();
 const x=normalize(input.lines),goods=x.lines.filter(l=>l.kind==='GOODS');
 if(!goods.length)return {lines:x.lines.map(l=>({lineRef:l.lineRef,movementRefs:[] as string[]}))};
 const sourceIds=[...new Set(goods.map(l=>l.sourceLineRef))].sort();
 const physical=new Map(goods.filter(l=>l.unitRef!==null).map(l=>[l.unitRef!,l]));
 const deltas=new Map<string,bigint>();for(const l of goods){const n=l.condition==='RESALABLE'?scaled(l.baseQty):0n;const total=(deltas.get(l.skuId)??0n)+n;parse(()=>quantityText(total));deltas.set(l.skuId,total);}
 const skuIds=[...deltas.keys()].sort(),unitIds=[...physical.keys()].sort();
 try{
  if(await tx('inventory_movement').where({source_kind:'SALES_RETURN',source_ref:returnRef}).first('id'))throw conflict();
  const original=await tx<JournalQuery>('inventory_movement').where({source_kind:'SALE',source_ref:saleRef,location_id:branchId}).whereIn('line_ref',sourceIds).orderBy('line_ref').orderBy('unit_id').select('line_ref','sku_id','unit_id','base_qty','available_delta','from_state','to_state').limit(601);
  if(original.length>600)throw conflict();
  const byLine=new Map<string,Journal[]>();for(const row of original){const rows=byLine.get(row.line_ref)??[];rows.push(row);byLine.set(row.line_ref,rows);}
  for(const sourceId of sourceIds){const fact=x.sources.get(sourceId)!,rows=byLine.get(sourceId)??[];
   if(!rows.length||rows.some(r=>r.sku_id!==fact.skuId||!String(r.available_delta).startsWith('-')||scaled(String(r.available_delta).slice(1))!==scaled(String(r.base_qty))))throw conflict();
   if(fact.serialized){const units=new Set(rows.map(r=>r.unit_id));if(units.size!==rows.length||units.has(null)||rows.some(r=>scaled(String(r.base_qty))!==1000000n||r.from_state!=='AVAILABLE'||r.to_state!=='SOLD')||goods.some(l=>l.sourceLineRef===sourceId&&!units.has(l.unitRef)))throw conflict();}
   else if(rows.length!==1||rows[0]!.unit_id!==null||rows[0]!.from_state!==null||rows[0]!.to_state!==null||scaled(String(rows[0]!.base_qty))<fact.qty)throw conflict();
  }
  // Original sale already required these protected balance rows; do not create a
  // missing row or silently repair corrupted history. Lock all affected SKUs,
  // including damaged-only items, before sorted physical units.
  const balances=await tx<Balance>('inventory_balance').where({location_id:branchId}).whereIn('sku_id',skuIds).orderBy('sku_id').forUpdate().select('sku_id','available_qty','version');
  if(balances.length!==skuIds.length||balances.some(v=>!deltas.has(v.sku_id)))throw conflict();
  const revisions=balances.filter(v=>deltas.get(v.sku_id)!>0n).map(v=>({b:v,qty:parse(()=>quantityText(scaled(String(v.available_qty))+deltas.get(v.sku_id)!)),version:nextVersion(String(v.version))}));
  const units=unitIds.length?await tx<Unit>('inventory_unit').whereIn('id',unitIds).orderBy('id').forUpdate().select('id','sku_id','location_id','state','sold_sale_ref','sold_line_ref','version'):[];
  if(units.length!==unitIds.length||units.some(u=>{const l=physical.get(u.id);return !l||u.sku_id!==l.skuId||u.location_id!==branchId||u.state!=='SOLD'||u.sold_sale_ref!==saleRef||u.sold_line_ref!==l.sourceLineRef;}))throw conflict();
  const movements=goods.map(l=>({id:randomUUID(),logical_key:createHash('sha256').update(JSON.stringify(['SALES_RETURN',returnRef,l.lineRef,l.unitRef??'AGGREGATE'])).digest(),source_kind:'SALES_RETURN',source_ref:returnRef,line_ref:l.lineRef,unit_id:l.unitRef,sku_id:l.skuId,location_id:branchId,base_qty:l.baseQty,available_delta:l.condition==='RESALABLE'?l.baseQty:'0',from_state:l.unitRef?'SOLD':null,to_state:l.unitRef?(l.condition==='RESALABLE'?'AVAILABLE':'UNAVAILABLE'):null,reason:l.condition==='RESALABLE'?'Sales return · Resalable':'Sales return · Damaged / not resalable',actor_id:a.user.id,payload_digest:changeDigest(key,action,returnRef,{originalSaleRef:saleRef,sourceLineRef:l.sourceLineRef,lineRef:l.lineRef,skuId:l.skuId,branchId,unitRef:l.unitRef,baseQty:l.baseQty,condition:l.condition})}));
  if(units.length){const values=units.map(()=> '(?::uuid,?::uuid,?::uuid,?::text,?::text,?::bigint,?::bigint)').join(',');const params=units.flatMap(u=>{const l=physical.get(u.id)!,resalable=l.condition==='RESALABLE';return [u.id,u.sku_id,l.sourceLineRef,resalable?'AVAILABLE':'UNAVAILABLE',resalable?null:'DAMAGED_RETURN',String(u.version),nextVersion(String(u.version))];});
   const changed=await tx.raw("UPDATE inventory_unit u SET state=v.state,unavailable_reason=v.reason,sold_sale_ref=NULL,sold_line_ref=NULL,version=v.new_version,updated_at=clock_timestamp() FROM (VALUES "+values+") AS v(id,sku_id,source_line_ref,state,reason,old_version,new_version) WHERE u.id=v.id AND u.sku_id=v.sku_id AND u.location_id=?::uuid AND u.state='SOLD' AND u.sold_sale_ref=?::uuid AND u.sold_line_ref=v.source_line_ref AND u.version=v.old_version",[...params,branchId,saleRef]);if(changed.rowCount!==units.length)throw conflict();}
  if(revisions.length){const values=revisions.map(()=> '(?::uuid,?::numeric,?::bigint,?::bigint)').join(',');const changed=await tx.raw('UPDATE inventory_balance b SET available_qty=v.qty,version=v.new_version FROM (VALUES '+values+') AS v(sku_id,qty,old_version,new_version) WHERE b.location_id=?::uuid AND b.sku_id=v.sku_id AND b.version=v.old_version',[...revisions.flatMap(v=>[v.b.sku_id,v.qty,v.b.version,v.version]),branchId]);if(changed.rowCount!==revisions.length)throw stale();}
  await tx('inventory_movement').insert(movements);
  return {lines:x.lines.map(l=>({lineRef:l.lineRef,movementRefs:movements.filter(m=>m.line_ref===l.lineRef).map(m=>m.id)}))};
 }catch(e){if(e&&typeof e==='object'&&'code'in e&&e.code==='23505'&&'constraint'in e&&['inventory_movement_identity','inventory_logical_key_unique'].includes(String(e.constraint)))throw conflict();return mapStockWriteError(e);}
}
