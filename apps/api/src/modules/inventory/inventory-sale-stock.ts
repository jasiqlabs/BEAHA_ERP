import type {AuthorizedIdentity,Tx} from '../identity/public.ts';
import {denied,id,invalid,requireActions,nextVersion,changeDigest} from '../identity/public.ts';
import {createHash,randomUUID} from 'node:crypto';
import {resolveScope} from '../locations/public.ts';
import {prepareSaleStockLines} from '../products/public.ts';
import {ApiFault} from '../../platform/http-fault.ts';
import {InventoryInputError,quantityScaled,quantityText} from './inventory-input.ts';
import {SaleStockSelectionError,saleStockDemand} from './inventory-sale-demand.ts';
export type SaleStockSelection={skuId:string;unitId:string;qty:string;serialUnitRefs:readonly string[]};
type Balance={sku_id:string;available_qty:string;version:string;location_id?:string};
type Unit={id:string;sku_id:string;version:string;serial_display:string;location_id?:string;state?:string};
const insufficient=()=>new ApiFault(409,{code:'INSUFFICIENT_STOCK',field:'quantity',message:'Not enough available stock. Refresh the selection and review the bill.'});
const unavailable=()=>new ApiFault(409,{code:'STOCK_UNIT_UNAVAILABLE',field:'serialUnitRefs',message:'A selected physical item is unavailable for sale. Refresh the selection.'});
/** Quote-only, no writes or reservation. Caller holds current identity policy guard.
 * Product owner locks canonical conversions first; stock balances and physical units
 * are then read in sorted order in the same caller transaction. */
async function lockStock(tx:Tx,a:AuthorizedIdentity,branchValue:string,selection:readonly SaleStockSelection[],completion:boolean){
 requireActions(a,'sales.pos.view','sales.pos.quote');
 if(completion)requireActions(a,'sales.pos.complete');
 const branchId=id(branchValue,'branchId'),scope=await resolveScope(a,completion?'sales.pos.complete':'sales.pos.quote',branchId,completion?'ACTIVE_WRITE':'CURRENT_READ',tx);
 if(scope.type!=='BRANCH')throw denied();
 if(!Array.isArray(selection)||!selection.length||selection.length>100)throw invalid('lines','Add between 1 and 100 bill items.');
 let count=0;
 const normalized=selection.map(l=>{
  if(!Array.isArray(l.serialUnitRefs)||(count+=l.serialUnitRefs.length)>500)throw invalid('serialUnitRefs','Select up to 500 physical items per bill.');
  return {skuId:id(l.skuId,'skuId'),unitId:id(l.unitId,'unitId'),qty:l.qty,serialUnitRefs:l.serialUnitRefs.map((x:string)=>id(x,'serialUnitRefs')).sort()};
 });
 try{
  const products=await prepareSaleStockLines(a,branchId,normalized,tx);
  const demand=saleStockDemand(normalized.map((l,i)=>{
   const p=products[i]!;
   return {skuId:p.skuId,kind:p.kind,serialized:p.serialized,baseScaled:quantityScaled(p.baseQty),unitRefs:l.serialUnitRefs};
  }));
  for(const n of demand.quantities.values())quantityText(n);
  const skuIds=[...demand.quantities.keys()].sort(),unitIds=[...demand.units.keys()].sort();
  const bq=tx<Balance>('inventory_balance').where({location_id:branchId}).whereIn('sku_id',skuIds).orderBy('sku_id').select('sku_id','available_qty','version');
  const balances=skuIds.length?await (completion?bq.forUpdate():bq.forShare()):[];
  if(balances.length!==skuIds.length||balances.some(b=>/^0(?:\.0{1,6})?$/.test(String(b.available_qty))||quantityScaled(String(b.available_qty))<demand.quantities.get(b.sku_id)!))throw insufficient();
  const uq=tx<Unit>('inventory_unit').where({location_id:branchId,state:'AVAILABLE'}).whereIn('id',unitIds).orderBy('id').select('id','sku_id','version','serial_display');
  const units=unitIds.length?await (completion?uq.forUpdate():uq.forShare()):[];
  if(units.length!==unitIds.length||units.some(u=>demand.units.get(u.id)!==u.sku_id))throw unavailable();
  // Only the selected physical units are projected; never an unrestricted serial directory.
  const imeis=unitIds.length?await tx('inventory_imei').whereIn('unit_id',unitIds).orderBy('unit_id').orderBy('imei').select('unit_id','imei') as {unit_id:string;imei:string}[]:[];
  const byUnit=new Map<string,string[]>();for(const row of imeis){const list=byUnit.get(row.unit_id)??[];list.push(row.imei);byUnit.set(row.unit_id,list);}
  const facts={lines:products.map((p,i)=>({...p,unitId:normalized[i]!.unitId,serialUnitRefs:normalized[i]!.serialUnitRefs})),balances:balances.map(b=>({skuId:b.sku_id,version:String(b.version)})),units:units.map(u=>({unitRef:u.id,skuId:u.sku_id,version:String(u.version),serialDisplay:u.serial_display,imeis:byUnit.get(u.id)??[]}))};
  return {facts,branchId,balances,units,demand};
 }catch(e){if(e instanceof SaleStockSelectionError||e instanceof InventoryInputError)throw invalid(e.field,e.message);throw e;}
}

/** Read-only quote; no stock writes or reservations. */
export async function reviewSaleStock(tx:Tx,a:AuthorizedIdentity,branchValue:string,selection:readonly SaleStockSelection[]){
 return (await lockStock(tx,a,branchValue,selection,false)).facts;
}
/** Internal completion participant only. Caller holds current identity/location,
 * source/customer/product/discount/wallet guards in the approved order.
 * Lock stock once with FOR UPDATE; never upgrade quote shared locks. Recompute
 * reviewed quote from facts, then post the locked selection in the SAME Tx
 * before allocating the invoice series. No transaction commit or HTTP route. */
export async function lockSaleStockForCompletion(tx:Tx,a:AuthorizedIdentity,branchValue:string,selection:readonly SaleStockSelection[]){
 const x=await lockStock(tx,a,branchValue,selection,true);
 // Capture authoritative values privately; the projected facts cannot alter writes.
 const lines=x.facts.lines.map(l=>({skuId:l.skuId,kind:l.kind,serialized:l.serialized,baseQty:l.baseQty,unitRefs:[...l.serialUnitRefs]}));
 let used=false;
 return {facts:x.facts,async post(sourceValue:string,lineValues:readonly string[],key:Buffer){
  requireActions(a,'sales.pos.complete');
  const sourceRef=id(sourceValue,'sale'),refs=lineValues.map(v=>id(v,'lineRef'));
  if(used||refs.length!==lines.length||new Set(refs).size!==refs.length||key.length<32)throw invalid('lines','Review the original bill items before completing.');
  used=true;
  const previous=await tx('inventory_movement').where({source_kind:'SALE',source_ref:sourceRef}).first('id');
  if(previous)throw new ApiFault(409,{code:'SALE_STOCK_ALREADY_POSTED',message:'This sale already has stock movements. Check its original result.'});
  const lineByUnit=new Map<string,string>();for(const [i,l] of lines.entries())for(const u of l.unitRefs)lineByUnit.set(u,refs[i]!);
  if(x.units.length){
   const values=x.units.map(()=> '(?::uuid,?::uuid,?::uuid,?::bigint,?::bigint)').join(',');
   const changed=await tx.raw("UPDATE inventory_unit u SET state='SOLD',sold_sale_ref=?::uuid,sold_line_ref=v.line_ref,version=v.new_version,updated_at=clock_timestamp() FROM (VALUES "+values+") AS v(id,sku_id,line_ref,old_version,new_version) WHERE u.id=v.id AND u.sku_id=v.sku_id AND u.location_id=?::uuid AND u.state='AVAILABLE' AND u.version=v.old_version",[sourceRef,...x.units.flatMap(u=>[u.id,u.sku_id,lineByUnit.get(u.id)!,String(u.version),nextVersion(String(u.version))]),x.branchId]);
   if(changed.rowCount!==x.units.length)throw unavailable();
  }
  if(x.balances.length){
   const values=x.balances.map(()=> '(?::uuid,?::numeric,?::numeric,?::bigint,?::bigint)').join(',');
   const params=x.balances.flatMap(b=>{const demand=x.demand.quantities.get(b.sku_id)!;return [b.sku_id,quantityText(quantityScaled(String(b.available_qty))-demand),quantityText(demand),String(b.version),nextVersion(String(b.version))];});
   const changed=await tx.raw('UPDATE inventory_balance b SET available_qty=v.qty,version=v.new_version FROM (VALUES '+values+') AS v(sku_id,qty,delta,old_version,new_version) WHERE b.location_id=?::uuid AND b.sku_id=v.sku_id AND b.version=v.old_version AND b.available_qty>=v.delta',[...params,x.branchId]);
   if(changed.rowCount!==x.balances.length)throw insufficient();
  }
  const movements=lines.flatMap((l,i)=>l.kind==='SERVICE'?[]:(l.serialized?l.unitRefs:[null]).map(unit=>{
   const lineRef=refs[i]!,qty=unit?'1':l.baseQty;
   return {id:randomUUID(),logical_key:createHash('sha256').update(JSON.stringify(['SALE',sourceRef,lineRef,unit??'AGGREGATE'])).digest(),source_kind:'SALE',source_ref:sourceRef,line_ref:lineRef,unit_id:unit,sku_id:l.skuId,location_id:x.branchId,base_qty:qty,available_delta:'-'+qty,from_state:unit?'AVAILABLE':null,to_state:unit?'SOLD':null,reason:'Retail sale',actor_id:a.user.id,payload_digest:changeDigest(key,'sales.pos.complete',sourceRef,{lineRef,unit,skuId:l.skuId,branchId:x.branchId,qty})};
  }));
  if(movements.length)await tx('inventory_movement').insert(movements);
  return {lines:refs.map(lineRef=>({lineRef,movementRefs:movements.filter(m=>m.line_ref===lineRef).map(m=>m.id)}))};
 }};
}
