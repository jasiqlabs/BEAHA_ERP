import type {AuthorizedIdentity,Tx} from '../identity/public.ts';
import {denied} from '../identity/public.ts';
import {reportLocationSelection} from '../locations/public.ts';
export async function inventoryReportChoices(tx:Tx,a:AuthorizedIdentity,key:string,field:string,refs:readonly string[]){
 if(!['PRODUCT_INVENTORY','BRANCH_STOCK','WAREHOUSE_STOCK'].includes(key)||field!=='skuId')throw denied();
 const allowed=await reportLocationSelection(tx,a,'reports.'+key.toLowerCase()+'.view',refs,key==='BRANCH_STOCK');
 if(key==='WAREHOUSE_STOCK'&&refs.some(r=>allowed.get(r)?.type!=='WAREHOUSE'))throw denied();
 const base=tx('inventory_balance').whereIn('location_id',[...refs]).select('sku_id as id');
 const serialized=tx('inventory_unit').whereIn('location_id',[...refs]).where({state:'UNAVAILABLE',unavailable_reason:'DAMAGED_RETURN'}).select('sku_id as id');
 const damaged=tx('inventory_movement').whereIn('location_id',[...refs]).where({source_kind:'SALES_RETURN',available_delta:0}).whereNull('unit_id').select('sku_id as id');
 const transit=tx('inventory_movement as m').whereIn('m.location_id',[...refs]).where('m.source_kind','STN_DISPATCH').whereNotExists(tx('inventory_movement as r').select(tx.raw('1')).where('r.source_kind','STN_RECEIPT').whereRaw('r.source_ref=m.source_ref AND r.line_ref=m.line_ref AND r.unit_id IS NOT DISTINCT FROM m.unit_id')).select('m.sku_id as id');
 return {query:tx.from(tx.queryBuilder().unionAll([base,serialized,damaged,transit],true).as('f')).select('f.id',tx.raw('NULL::text AS label'))};
}
