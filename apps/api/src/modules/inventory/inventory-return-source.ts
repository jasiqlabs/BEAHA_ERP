import type {AuthorizedIdentity,Tx} from '../identity/public.ts';
import {denied,id,invalid,requireActions} from '../identity/public.ts';
import {resolveScope} from '../locations/public.ts';

export type OriginalSoldUnit={unitRef:string;skuId:string;sourceLineId:string};
type UnitRow={id:string;sku_id:string;sold_line_ref:string;serial_display:string};
/** Read-only BE07 return-source seam, called with actual BE13 original invoice
 * references. Only units STILL sold against that exact sale, line, SKU and
 * original branch are projected. Returned/resold units are not selectable.
 * No general serial lookup, catalog-active gate or stock mutation. */
export async function eligibleSoldReturnUnits(tx:Tx,a:AuthorizedIdentity,branchValue:string,saleValue:string,expected:readonly OriginalSoldUnit[]){
 requireActions(a,'sales_returns.view','sales_returns.lookup');
 const branchId=id(branchValue,'branchId'),saleRef=id(saleValue,'originalSaleRef');
 const scope=await resolveScope(a,'sales_returns.lookup',branchId,'ACTIVE_WRITE',tx);
 if(scope.type!=='BRANCH'||scope.id!==branchId)throw denied();
 if(!Array.isArray(expected)||expected.length>500)throw invalid('lines','Review the original physical items.');
 const map=new Map<string,OriginalSoldUnit>();
 for(const x of expected){const unitRef=id(x.unitRef,'unitRef');if(map.has(unitRef))throw invalid('lines','Review distinct original physical items.');map.set(unitRef,{unitRef,skuId:id(x.skuId,'skuId'),sourceLineId:id(x.sourceLineId,'sourceLineId')});}
 if(!map.size)return [];
 const rows=await tx('inventory_unit').where({location_id:branchId,state:'SOLD',sold_sale_ref:saleRef}).whereIn('id',[...map.keys()].sort()).select('id','sku_id','sold_line_ref','serial_display').orderBy('id') as UnitRow[];
 const eligible=rows.filter(r=>{const x=map.get(r.id);return x&&r.sku_id===x.skuId&&r.sold_line_ref===x.sourceLineId;});
 const refs=eligible.map(r=>r.id);
 const imeis=refs.length?await tx('inventory_imei').whereIn('unit_id',refs).select('unit_id','imei').orderBy('unit_id').orderBy('imei') as {unit_id:string;imei:string}[]:[];
 const byUnit=new Map<string,string[]>();for(const r of imeis){const list=byUnit.get(r.unit_id)??[];list.push(r.imei);byUnit.set(r.unit_id,list);}
 return eligible.map(r=>({unitRef:r.id,skuId:r.sku_id,sourceLineId:r.sold_line_ref,serialDisplay:r.serial_display,imeis:byUnit.get(r.id)??[]}));
}
