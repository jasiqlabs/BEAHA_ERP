import {requireActions,invalid,id} from '../identity/public.ts';
import type {Tx,AuthorizedIdentity} from '../identity/public.ts';
import {resolveScope} from '../locations/public.ts';
import {quantityScaled,quantityText} from './inventory-input.ts';
/** Called by composition from a delivered catalog query after catalog scope and row eligibility checks.
 * This owner independently requires current stock permission and scope; no prices or serials. */
export async function inventoryCatalogAvailability(tx:Tx,a:AuthorizedIdentity,locationId:string,skuIds:readonly string[]){
 requireActions(a,'inventory.stock.view');await resolveScope(a,'inventory.stock.view',locationId,'CURRENT_READ',tx);
 if(skuIds.length>52)throw invalid('skuId','Choose a bounded catalog page.');
 const ids=[...new Set(skuIds.map(x=>id(x)))];const out=new Map(ids.map(x=>[x,'0']));
 if(!ids.length)return out;
 const rows=await tx('inventory_balance').where({location_id:locationId}).whereIn('sku_id',ids).select('sku_id','available_qty') as {sku_id:string;available_qty:string}[];
 for(const row of rows){const v=String(row.available_qty);out.set(row.sku_id,/^0(?:\.0{1,6})?$/.test(v)?'0':quantityText(quantityScaled(v)));}
 return out;
}
