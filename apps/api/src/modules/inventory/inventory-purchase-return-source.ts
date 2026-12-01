import type {AuthorizedIdentity,Tx} from '../identity/public.ts';
import {absent,denied,id,invalid,requireActions} from '../identity/public.ts';
import {resolveScope} from '../locations/public.ts';
import {parse} from './inventory-inward-service.ts';
import {quantityScaled,quantityText} from './inventory-input.ts';
export type PurchaseReturnSourceLine={sourceLineId:string;skuId:string;kind:'GOODS'|'SERVICE';serialized:boolean;baseQty:string;unitRefs:readonly string[]};
type Movement={line_ref:string;sku_id:string;unit_id:string|null;base_qty:string};
type Unit={id:string;sku_id:string;serial_display:string};
const scaled=(v:string)=>/^0(?:\.0{1,6})?$/.test(v)?0n:parse(()=>quantityScaled(v));
/** Read-only current availability tied to exact original BE08 acquisition.
 * No inventory history disclosure, new stock reservation or current catalog
 * active gate. For aggregate stock, the caller must also enforce cumulative
 * original entitlement and combined same-SKU selection. Completion rechecks
 * under sorted owner locks; this read is never a reservation. */
export async function eligiblePurchaseReturnStock(tx:Tx,a:AuthorizedIdentity,locationValue:string,purchaseValue:string,input:readonly PurchaseReturnSourceLine[]){
 requireActions(a,'purchase_returns.view','purchase_returns.lookup');
 const locationId=id(locationValue,'locationId'),purchaseRef=id(purchaseValue,'originalPurchaseRef'),loc=await resolveScope(a,'purchase_returns.lookup',locationId,'ACTIVE_WRITE',tx);
 if(loc.id!==locationId||loc.type!=='BRANCH'&&loc.type!=='WAREHOUSE')throw denied();
 if(!Array.isArray(input)||!input.length||input.length>100)throw invalid('lines','Review the original purchase items.');
 const lines=new Map<string,PurchaseReturnSourceLine>(),expected=new Map<string,PurchaseReturnSourceLine>();
 for(const l of input){
  const sourceLineId=id(l.sourceLineId,'sourceLineId'),skuId=id(l.skuId,'skuId'),baseQty=parse(()=>quantityText(quantityScaled(l.baseQty)));
  if(lines.has(sourceLineId)||l.kind!=='GOODS'&&l.kind!=='SERVICE'||typeof l.serialized!=='boolean'||!Array.isArray(l.unitRefs)||l.kind==='SERVICE'&&l.serialized||l.serialized!==Boolean(l.unitRefs.length)||l.serialized&&baseQty!==String(l.unitRefs.length))throw invalid('lines','Review the original purchase items.');
  const line:PurchaseReturnSourceLine={sourceLineId,skuId,kind:l.kind,serialized:l.serialized,baseQty,unitRefs:l.unitRefs.map((u:unknown)=>id(u,'unitRef'))};lines.set(sourceLineId,line);
  for(const unit of line.unitRefs){if(expected.has(unit)||expected.size>=500)throw invalid('lines','Review distinct original physical items.');expected.set(unit,line);}
 }
 const goods=[...lines.values()].filter(l=>l.kind==='GOODS'),skuIds=[...new Set(goods.map(l=>l.skuId))].sort();
 const movements=await tx('inventory_movement').where({source_kind:'PURCHASE',source_ref:purchaseRef,location_id:locationId}).whereIn('line_ref',[...lines.keys()]).select('line_ref','sku_id','unit_id','base_qty').limit(601) as Movement[];
 if(movements.length>600)throw absent();
 const byLine=new Map<string,Movement[]>();for(const m of movements){const l=lines.get(m.line_ref);if(!l||l.kind!=='GOODS'||m.sku_id!==l.skuId||Boolean(m.unit_id)!==l.serialized)throw absent();const v=byLine.get(m.line_ref)??[];v.push(m);byLine.set(m.line_ref,v);}
 for(const l of goods){const rows=byLine.get(l.sourceLineId)??[];
  if(rows.length!==(l.serialized?l.unitRefs.length:1)||rows.reduce((n,m)=>n+scaled(String(m.base_qty)),0n)!==scaled(l.baseQty)||l.serialized&&(new Set(rows.map(m=>m.unit_id)).size!==l.unitRefs.length||rows.some(m=>!m.unit_id||expected.get(m.unit_id)!==l||scaled(String(m.base_qty))!==1000000n)))throw absent();
 }
 const balances=skuIds.length?await tx('inventory_balance').where({location_id:locationId}).whereIn('sku_id',skuIds).select('sku_id','available_qty') as {sku_id:string;available_qty:string}[]:[];
 const available=new Map(balances.map(b=>[b.sku_id,scaled(String(b.available_qty))]));
 const units=expected.size?await tx('inventory_unit').where({location_id:locationId,state:'AVAILABLE'}).whereIn('id',[...expected.keys()].sort()).select('id','sku_id','serial_display').orderBy('id') as Unit[]:[];
 if(units.some(u=>expected.get(u.id)?.skuId!==u.sku_id))throw absent();
 const imeis=units.length?await tx('inventory_imei').whereIn('unit_id',units.map(u=>u.id)).select('unit_id','imei').orderBy('unit_id').orderBy('imei') as {unit_id:string;imei:string}[]:[];
 const byUnit=new Map<string,string[]>();for(const im of imeis){const list=byUnit.get(im.unit_id)??[];list.push(im.imei);byUnit.set(im.unit_id,list);}
 const count=new Map<string,bigint>();for(const u of units)count.set(u.sku_id,(count.get(u.sku_id)??0n)+1000000n);
 if([...count].some(([sku,n])=>n>(available.get(sku)??0n)))throw absent();
 return [...lines.values()].map(l=>({sourceLineId:l.sourceLineId,...(l.kind==='SERVICE'?{}:{availableQty:quantityText(l.serialized?BigInt(units.filter(u=>expected.get(u.id)===l).length)*1000000n:available.get(l.skuId)??0n)}),eligibleUnits:units.filter(u=>expected.get(u.id)===l).map(u=>({unitRef:u.id,serialDisplay:u.serial_display,imeis:byUnit.get(u.id)??[]}))}));
}
