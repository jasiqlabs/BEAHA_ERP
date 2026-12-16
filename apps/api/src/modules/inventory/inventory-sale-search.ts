import type {AuthorizedIdentity,Tx} from '../identity/public.ts';
import {denied,id,invalid,requireActions} from '../identity/public.ts';
import {resolveScope} from '../locations/public.ts';
import {quantityScaled,quantityText} from './inventory-input.ts';
async function branch(tx:Tx,a:AuthorizedIdentity,value:string){
 requireActions(a,'sales.pos.view','sales.pos.quote');
 const scope=await resolveScope(a,'sales.pos.quote',id(value,'branchId'),'CURRENT_READ',tx);
 if(scope.type!=='BRANCH')throw denied();return scope.id;
}
export async function saleAvailability(tx:Tx,a:AuthorizedIdentity,branchId:string,skuIds:readonly string[]){
 const location=await branch(tx,a,branchId);if(skuIds.length>150)throw invalid('search','Choose fewer products.');
 if(!skuIds.length)return new Map<string,string>();
 const rows=await tx('inventory_balance').where({location_id:location}).whereIn('sku_id',[...new Set(skuIds.map(x=>id(x,'skuId')))]).select('sku_id','available_qty') as {sku_id:string;available_qty:string}[];
 return new Map(rows.map(x=>[x.sku_id,/^0(?:\.0{1,6})?$/.test(String(x.available_qty))?'0':quantityText(quantityScaled(String(x.available_qty)))]));
}
/** No inaccessible serial existence disclosure: only current branch AVAILABLE units. */
export async function salePhysicalMatches(tx:Tx,a:AuthorizedIdentity,branchId:string,search:string){
 const location=await branch(tx,a,branchId);if(!search)return {items:[],truncated:false};
 const q=tx('inventory_unit as u').where({'u.location_id':location,'u.state':'AVAILABLE'}).select('u.id','u.sku_id','u.serial_display','u.serial_key');
 q.where(function(){this.whereRaw('u.serial_key=lower(?)',[search]);if(/^[0-9]{15}$/.test(search))this.orWhereExists(tx('inventory_imei as i').whereRaw('i.unit_id=u.id').where('i.imei',search).select('i.unit_id'));});
 const rows=await q.orderBy('u.serial_key').orderBy('u.id').limit(51) as {id:string;sku_id:string;serial_display:string;serial_key:string}[];
 return {items:rows.slice(0,50).map(u=>({skuId:u.sku_id,unitRef:u.id,serialDisplay:u.serial_display})),truncated:rows.length>50};
}

/** Inventory-owner immutable identifiers for the already branch-authorized, bounded
 * original sale unit page. Internal only; no general inventory lookup or stock state. */
export async function historicalSaleIdentifiers(tx:Tx,a:AuthorizedIdentity,unitRefs:readonly string[]){
 requireActions(a,'customers.view','sales.history.view','sales.invoice.view');
 if(unitRefs.length>50)throw invalid('sale','Choose fewer recorded products.');
 const ids=[...new Set(unitRefs.map(v=>id(v,'unitRef')))];
 const result=new Map<string,{serialDisplay:string;imeis:string[]}>();
 if(!ids.length)return result;
 const rows=await tx('inventory_unit').whereIn('id',ids).select('id','serial_display') as {id:string;serial_display:string}[];
 for(const row of rows)result.set(row.id,{serialDisplay:row.serial_display,imeis:[]});
 const imeis=await tx('inventory_imei').whereIn('unit_id',ids).select('unit_id','imei').orderBy('imei') as {unit_id:string;imei:string}[];
 for(const item of imeis){const device=result.get(item.unit_id);if(device)device.imeis.push(item.imei);}
 return result;
}
