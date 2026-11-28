import {createHash,randomUUID} from 'node:crypto';
import type {Tx,AuthorizedIdentity} from '../identity/public.ts';
import {id,invalid,requireActions,nextVersion,stale,changeDigest} from '../identity/public.ts';
import {transferEndpoints} from '../locations/public.ts';
import {prepareTransferLines} from '../products/public.ts';
import {ApiFault} from '../../platform/http-fault.ts';
import {parse} from './inventory-inward-service.ts';
import {quantityScaled,quantityText} from './inventory-input.ts';
import {normalizeTransferSelections,prepareTransferSelection,sameTransferConversion,transferDemand} from './inventory-transfer-policy.ts';
import type {TransferSelection,TransferStockLine} from './inventory-transfer-policy.ts';
type Action='stock_transfers.create'|'stock_transfers.edit'|'stock_transfers.dispatch';
type Balance={sku_id:string;available_qty:string;version:string};
type Unit={id:string;sku_id:string;version:string};
const zero=/^0(?:\.0{1,6})?$/;
const insufficient=()=>new ApiFault(409,{code:'INSUFFICIENT_STOCK',field:'quantity',message:'Not enough available stock. Refresh the selection and review the transfer.'});
const unavailable=()=>new ApiFault(409,{code:'STOCK_UNIT_UNAVAILABLE',field:'unitRefs',message:'A selected physical unit is no longer available. Refresh the selection.'});
const conversion=()=>new ApiFault(409,{code:'TRANSFER_CONVERSION_CHANGED',field:'lines',message:'A product or unit conversion changed. Review and save the draft again before dispatch.'});
/** BE07 stock authority. Caller owns an authorized STN document and one same Tx.
 * Lock product families/SKUs, then all balances, then physical units in canonical order.
 * No reservation during draft review. Dispatch never commits independently. */
async function eligible(tx:Tx,a:AuthorizedIdentity,action:Action,sourceId:string,destinationId:string,requestKey:string,selection:readonly TransferSelection[]){
 requireActions(a,action);
 const endpoints=await transferEndpoints(tx,a,action,sourceId,destinationId);
 const normalized=parse(()=>normalizeTransferSelections(sourceId,requestKey,selection));
 const products=await prepareTransferLines(a,normalized,tx,action);
 const lines=normalized.map((l,i)=>parse(()=>prepareTransferSelection(l,products[i]!)));
 const demand=parse(()=>transferDemand(lines)),skuIds=[...demand.quantities.keys()].sort(),unitIds=[...demand.units.keys()].sort();
 const balanceQuery=tx<Balance>('inventory_balance').where({location_id:endpoints.source.id}).whereIn('sku_id',skuIds).orderBy('sku_id').select('sku_id','available_qty','version');
 const balances=await (action==='stock_transfers.dispatch'?balanceQuery.forUpdate():balanceQuery.forShare());
 if(balances.length!==skuIds.length)throw insufficient();
 const revisions=balances.map(b=>{const n=zero.test(String(b.available_qty))?0n:parse(()=>quantityScaled(String(b.available_qty))),q=demand.quantities.get(b.sku_id)!;if(n<q)throw insufficient();return {b,qty:parse(()=>quantityText(n-q)),version:nextVersion(String(b.version))};});
 const unitQuery=tx<Unit>('inventory_unit').where({location_id:endpoints.source.id,state:'AVAILABLE'}).whereIn('id',unitIds).orderBy('id').select('id','sku_id','version');
 const units=unitIds.length?await (action==='stock_transfers.dispatch'?unitQuery.forUpdate():unitQuery.forShare()):[];
 if(units.length!==unitIds.length||units.some(u=>u.sku_id!==demand.units.get(u.id)?.skuId))throw unavailable();
 return {endpoints,lines,demand,revisions,units};
}
export async function reviewTransferStock(tx:Tx,a:AuthorizedIdentity,action:'stock_transfers.create'|'stock_transfers.edit',sourceId:string,destinationId:string,requestKey:string,selection:readonly TransferSelection[]){
 if(action!=='stock_transfers.create'&&action!=='stock_transfers.edit')throw invalid('request','Review the stock transfer action.');
 const x=await eligible(tx,a,action,sourceId,destinationId,requestKey,selection);return x.lines;
}
export async function dispatchTransferStock(tx:Tx,a:AuthorizedIdentity,input:{sourceRef:string;sourceId:string;destinationId:string;requestKey:string;lines:readonly TransferStockLine[]},key:Buffer){
 const action='stock_transfers.dispatch';requireActions(a,action);
 const sourceRef=id(input.sourceRef,'transfer'),refs=input.lines.map(l=>id(l.lineRef,'lineRef'));
 if(new Set(refs).size!==refs.length)throw invalid('lines','Review the distinct transfer lines.');
 const x=await eligible(tx,a,action,input.sourceId,input.destinationId,input.requestKey,input.lines);
 if(x.lines.some((l,i)=>!parse(()=>sameTransferConversion(input.lines[i]!,l))))throw conversion();
 // STN owner row lock and version/key replay precede this call. A second invocation
 // must fail before stock changes, even if caller erroneously skips replay handling.
 const existing=await tx('inventory_movement').where({source_ref:sourceRef,source_kind:'STN_DISPATCH'}).first('id');
 if(existing)throw new ApiFault(409,{code:'TRANSFER_ALREADY_DISPATCHED',message:'This transfer was already dispatched. Refresh its current status.'});
 const sourceId=x.endpoints.source.id,destinationId=x.endpoints.destination.id;
 for(const u of x.units){const lineRef=refs[x.demand.units.get(u.id)!.lineIndex]!;
  if(await tx('inventory_unit').where({id:u.id,sku_id:u.sku_id,location_id:sourceId,state:'AVAILABLE',version:u.version}).update({state:'IN_TRANSIT',location_id:null,transit_ref:sourceRef,transit_line_ref:lineRef,transit_source_id:sourceId,transit_destination_id:destinationId,version:nextVersion(String(u.version)),updated_at:tx.fn.now()})!==1)throw unavailable();
 }
 for(const v of x.revisions){if(await tx('inventory_balance').where({location_id:sourceId,sku_id:v.b.sku_id,version:v.b.version}).update({available_qty:v.qty,version:v.version})!==1)throw stale();}
 const movements=x.lines.flatMap((l,index)=>(l.serialized?l.unitRefs:[null]).map(unit=>{const lineRef=refs[index]!,qty=unit?'1':l.baseQty;return {id:randomUUID(),logical_key:createHash('sha256').update(JSON.stringify(['STN_DISPATCH',sourceRef,lineRef,unit??'AGGREGATE'])).digest(),source_kind:'STN_DISPATCH',source_ref:sourceRef,line_ref:lineRef,unit_id:unit,sku_id:l.skuId,location_id:sourceId,base_qty:qty,available_delta:'-'+qty,from_state:unit?'AVAILABLE':null,to_state:unit?'IN_TRANSIT':null,reason:'Stock transfer dispatch',actor_id:a.user.id,payload_digest:changeDigest(key,action,sourceRef,{lineRef,unit,skuId:l.skuId,sourceId,destinationId,qty})};}));
 await tx('inventory_movement').insert(movements);
 return {lines:x.lines.map((l,i)=>({lineRef:refs[i]!,movementRefs:movements.filter(m=>m.line_ref===refs[i]).map(m=>m.id)}))};
}

/** Only expected unit references from an already-authorized STN detail; not a stock directory. */
export async function transferDocumentUnits(tx:Tx,a:AuthorizedIdentity,refs:readonly string[]){
 requireActions(a,'stock_transfers.view');
 if(refs.length>500)throw invalid('lines','Review the transfer physical units.');
 const ids=[...new Set(refs)];
 const units=ids.length?await tx('inventory_unit').whereIn('id',ids).select('id','serial_display') as {id:string;serial_display:string}[]:[];
 const imeis=ids.length?await tx('inventory_imei').whereIn('unit_id',ids).orderBy('imei').select('unit_id','imei') as {unit_id:string;imei:string}[]:[];
 if(units.length!==ids.length)throw new ApiFault(409,{code:'TRANSFER_UNIT_UNAVAILABLE',message:'The transfer physical unit details are unavailable.'});
 const byUnit=new Map<string,string[]>();for(const row of imeis){const x=byUnit.get(row.unit_id)??[];x.push(row.imei);byUnit.set(row.unit_id,x);}
 return new Map(units.map(u=>[u.id,{unitRef:u.id,serialDisplay:u.serial_display,imeis:byUnit.get(u.id)??[]}]));
}
