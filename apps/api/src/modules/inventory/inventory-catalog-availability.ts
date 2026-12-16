import {requireActions,invalid,id} from '../identity/public.ts';
import type {Tx,AuthorizedIdentity} from '../identity/public.ts';
import {resolveScope} from '../locations/public.ts';
import {inventoryStockProducts} from '../products/public.ts';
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

/** Preserve decimal precision; family totals can exceed an individual SKU's bound. */
export function familyQuantityText(value:unknown){
 const qty=String(value);if(!/^(0|[1-9][0-9]*)(\.[0-9]{1,6})?$/.test(qty))throw invalid('quantity','Stock availability is temporarily unavailable.');
 return qty.includes('.')?qty.replace(/0+$/,'').replace(/\.$/,''):qty;
}

/** Bounded family-page stock projection. Product owner supplies active SKU identities;
 * inventory owns the location guard and exact base-unit balance aggregation. */
export async function inventoryFamilyAvailability(tx:Tx,a:AuthorizedIdentity,locationId:string,familyIds:readonly string[]){
 requireActions(a,'inventory.stock.view');await resolveScope(a,'inventory.stock.view',locationId,'CURRENT_READ',tx);
 if(familyIds.length>50)throw invalid('product','Choose a bounded item page.');
 const ids=[...new Set(familyIds.map(x=>id(x)))],out=new Map(ids.map(x=>[x,'0']));
 if(!ids.length)return out;
 const products=inventoryStockProducts(a,tx).select('s.family_id').whereIn('s.family_id',ids).where({'f.active':true,'s.active':true});
 const rows=await tx.from(products.as('p')).join('inventory_balance as b','b.sku_id','p.sku_id')
  .where('b.location_id',locationId).groupBy('p.family_id')
  .select('p.family_id',tx.raw('sum(b.available_qty)::text AS available_qty')) as {family_id:string;available_qty:string}[];
 // A family sum may exceed a single SKU's precision bound; preserve the exact decimal text.
 for(const row of rows)out.set(row.family_id,familyQuantityText(row.available_qty));
 return out;
}
