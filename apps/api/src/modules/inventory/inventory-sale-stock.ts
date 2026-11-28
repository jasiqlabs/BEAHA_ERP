import type {AuthorizedIdentity,Tx} from '../identity/public.ts';
import {denied,id,invalid,requireActions} from '../identity/public.ts';
import {resolveScope} from '../locations/public.ts';
import {prepareSaleStockLines} from '../products/public.ts';
import {ApiFault} from '../../platform/http-fault.ts';
import {InventoryInputError,quantityScaled,quantityText} from './inventory-input.ts';
import {SaleStockSelectionError,saleStockDemand} from './inventory-sale-demand.ts';
export type SaleStockSelection={skuId:string;unitId:string;qty:string;serialUnitRefs:readonly string[]};
type Balance={sku_id:string;available_qty:string;version:string};
type Unit={id:string;sku_id:string;version:string;serial_display:string};
const insufficient=()=>new ApiFault(409,{code:'INSUFFICIENT_STOCK',field:'quantity',message:'Not enough available stock. Refresh the selection and review the bill.'});
const unavailable=()=>new ApiFault(409,{code:'STOCK_UNIT_UNAVAILABLE',field:'serialUnitRefs',message:'A selected physical item is unavailable for sale. Refresh the selection.'});
/** Quote-only, no writes or reservation. Caller holds current identity policy guard.
 * Product owner locks canonical conversions first; stock balances and physical units
 * are then read in sorted order in the same caller transaction. */
export async function reviewSaleStock(tx:Tx,a:AuthorizedIdentity,branchValue:string,selection:readonly SaleStockSelection[]){
 requireActions(a,'sales.pos.view','sales.pos.quote');
 const branchId=id(branchValue,'branchId'),scope=await resolveScope(a,'sales.pos.quote',branchId,'CURRENT_READ',tx);
 if(scope.type!=='BRANCH')throw denied();
 if(!Array.isArray(selection)||!selection.length||selection.length>100)throw invalid('lines','Add between 1 and 100 bill items.');
 let count=0;
 const normalized=selection.map(l=>{
  if(!Array.isArray(l.serialUnitRefs)||(count+=l.serialUnitRefs.length)>500)throw invalid('serialUnitRefs','Select up to 500 physical items per bill.');
  return {skuId:id(l.skuId,'skuId'),unitId:id(l.unitId,'unitId'),qty:l.qty,serialUnitRefs:l.serialUnitRefs.map(x=>id(x,'serialUnitRefs')).sort()};
 });
 try{
  const products=await prepareSaleStockLines(a,branchId,normalized,tx);
  const demand=saleStockDemand(normalized.map((l,i)=>{
   const p=products[i]!;
   return {skuId:p.skuId,kind:p.kind,serialized:p.serialized,baseScaled:quantityScaled(p.baseQty),unitRefs:l.serialUnitRefs};
  }));
  for(const n of demand.quantities.values())quantityText(n);
  const skuIds=[...demand.quantities.keys()].sort(),unitIds=[...demand.units.keys()].sort();
  const balances=skuIds.length?await tx<Balance>('inventory_balance').where({location_id:branchId}).whereIn('sku_id',skuIds).orderBy('sku_id').forShare().select('sku_id','available_qty','version'):[];
  if(balances.length!==skuIds.length||balances.some(b=>/^0(?:\.0{1,6})?$/.test(String(b.available_qty))||quantityScaled(String(b.available_qty))<demand.quantities.get(b.sku_id)!))throw insufficient();
  const units=unitIds.length?await tx<Unit>('inventory_unit').where({location_id:branchId,state:'AVAILABLE'}).whereIn('id',unitIds).orderBy('id').forShare().select('id','sku_id','version','serial_display'):[];
  if(units.length!==unitIds.length||units.some(u=>demand.units.get(u.id)!==u.sku_id))throw unavailable();
  // Only the selected physical units are projected; never an unrestricted serial directory.
  const imeis=unitIds.length?await tx('inventory_imei').whereIn('unit_id',unitIds).orderBy('unit_id').orderBy('imei').select('unit_id','imei') as {unit_id:string;imei:string}[]:[];
  const byUnit=new Map<string,string[]>();for(const row of imeis){const list=byUnit.get(row.unit_id)??[];list.push(row.imei);byUnit.set(row.unit_id,list);}
  return {lines:products.map((p,i)=>({...p,unitId:normalized[i]!.unitId,serialUnitRefs:normalized[i]!.serialUnitRefs})),balances:balances.map(b=>({skuId:b.sku_id,version:String(b.version)})),units:units.map(u=>({unitRef:u.id,skuId:u.sku_id,version:String(u.version),serialDisplay:u.serial_display,imeis:byUnit.get(u.id)??[]}))};
 }catch(e){if(e instanceof SaleStockSelectionError||e instanceof InventoryInputError)throw invalid(e.field,e.message);throw e;}
}
