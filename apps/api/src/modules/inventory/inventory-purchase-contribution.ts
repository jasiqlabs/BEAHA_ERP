import {id,invalid,requireActions} from '../identity/public.ts';
import type {AuthorizedIdentity,Tx} from '../identity/public.ts';
import {resolveScope} from '../locations/public.ts';
/** Original scoped stock contribution only, not current balance or other stock history. */
export async function purchaseStockContribution(tx:Tx,a:AuthorizedIdentity,sourceRef:string,locationId:string,lineRefs:readonly string[]){
 requireActions(a,'purchases.view','inventory.movement.view');
 await resolveScope(a,'inventory.movement.view',id(locationId,'locationId'),'HISTORICAL_READ',tx);
 const source=id(sourceRef,'purchaseId'),refs=[...new Set(lineRefs.map(l=>id(l,'lineRef')))];
 if(refs.length>100)throw invalid('lines','Review the purchase lines.');
 if(!refs.length)return new Map<string,{quantity:string;unitCount:number;movementCount:number;movementRefs:string[]}>();
 const rows=await tx('inventory_movement').where({source_kind:'PURCHASE',source_ref:source,location_id:locationId}).whereIn('line_ref',refs).groupBy('line_ref').select('line_ref',tx.raw("sum(base_qty)::text AS quantity"),tx.raw("count(unit_id)::int AS unit_count"),tx.raw("count(*)::int AS movement_count"),tx.raw("array_agg(id ORDER BY id) AS movement_refs")) as {line_ref:string;quantity:string;unit_count:number;movement_count:number;movement_refs:string[]}[];
 return new Map(rows.map(r=>[r.line_ref,{quantity:r.quantity.includes('.')?r.quantity.replace(/0+$/,'').replace(/\.$/,''):r.quantity,unitCount:r.unit_count,movementCount:r.movement_count,movementRefs:r.movement_refs}]));
}
