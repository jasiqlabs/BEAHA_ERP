import {createHash,randomUUID} from 'node:crypto';
import type {Tx,AuthorizedIdentity} from '../identity/public.ts';
import {id,invalid,requireActions,nextVersion,stale,changeDigest,prefixPattern,cursorBinding,encodeCursor,decodeCursor,absent} from '../identity/public.ts';
import {transferEndpoints} from '../locations/public.ts';
import {prepareTransferLines,transferProducts,transferProductUnits} from '../products/public.ts';
import {ApiFault} from '../../platform/http-fault.ts';
import {parse} from './inventory-inward-service.ts';
import {quantityScaled,quantityText} from './inventory-input.ts';
import {normalizeTransferSelections,prepareTransferSelection,sameTransferConversion,transferDemand} from './inventory-transfer-policy.ts';
import type {TransferSelection,TransferStockLine} from './inventory-transfer-policy.ts';
type Action='stock_transfers.create'|'stock_transfers.edit'|'stock_transfers.dispatch';
type Balance={location_id:string;sku_id:string;available_qty:string;version:string};
type Unit={id:string;sku_id:string;location_id:string|null;state:'AVAILABLE'|'IN_TRANSIT'|'SOLD'|'UNAVAILABLE';version:string};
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
export async function dispatchTransferStock(tx:Tx,a:AuthorizedIdentity,input:{sourceRef:string;numberDisplay:string;sourceId:string;destinationId:string;requestKey:string;lines:readonly TransferStockLine[]},key:Buffer){
 const action='stock_transfers.dispatch';requireActions(a,action);
 if(!/^STN-[1-9][0-9]{0,18}$/.test(input.numberDisplay))throw invalid('transfer','Review the transfer number.');
 const sourceRef=id(input.sourceRef,'transfer'),refs=input.lines.map(l=>id(l.lineRef,'lineRef'));
 if(new Set(refs).size!==refs.length)throw invalid('lines','Review the distinct transfer lines.');
 const x=await eligible(tx,a,action,input.sourceId,input.destinationId,input.requestKey,input.lines);
 if(x.lines.some((l,i)=>!parse(()=>sameTransferConversion(input.lines[i]!,l))))throw conversion();
 // STN owner row lock and version/key replay precede this call. A second invocation
 // must fail before stock changes, even if caller erroneously skips replay handling.
 const existing=await tx('inventory_movement').where({source_ref:sourceRef,source_kind:'STN_DISPATCH'}).first('id');
 if(existing)throw new ApiFault(409,{code:'TRANSFER_ALREADY_DISPATCHED',message:'This transfer was already dispatched. Refresh its current status.'});
 const sourceId=x.endpoints.source.id,destinationId=x.endpoints.destination.id;
 if(x.units.length){
  const values=x.units.map(()=> '(?::uuid,?::uuid,?::uuid,?::bigint,?::bigint)').join(',');
  const changed=await tx.raw("UPDATE inventory_unit u SET state='IN_TRANSIT',location_id=NULL,transit_ref=?::uuid,transit_line_ref=v.line_ref,transit_source_id=?::uuid,transit_destination_id=?::uuid,version=v.new_version,updated_at=clock_timestamp() FROM (VALUES "+values+") AS v(id,sku_id,line_ref,old_version,new_version) WHERE u.id=v.id AND u.sku_id=v.sku_id AND u.location_id=?::uuid AND u.state='AVAILABLE' AND u.version=v.old_version",[sourceRef,sourceId,destinationId,...x.units.flatMap(u=>[u.id,u.sku_id,refs[x.demand.units.get(u.id)!.lineIndex]!,u.version,nextVersion(String(u.version))]),sourceId]);
  if(changed.rowCount!==x.units.length)throw unavailable();
 }
 const values=x.revisions.map(()=> '(?::uuid,?::numeric,?::bigint,?::bigint)').join(',');
 const changed=await tx.raw('UPDATE inventory_balance b SET available_qty=v.qty,version=v.new_version FROM (VALUES '+values+') AS v(sku_id,qty,old_version,new_version) WHERE b.location_id=?::uuid AND b.sku_id=v.sku_id AND b.version=v.old_version',[...x.revisions.flatMap(v=>[v.b.sku_id,v.qty,v.b.version,v.version]),sourceId]);
 if(changed.rowCount!==x.revisions.length)throw stale();
 const movements=x.lines.flatMap((l,index)=>(l.serialized?l.unitRefs:[null]).map(unit=>{const lineRef=refs[index]!,qty=unit?'1':l.baseQty;return {id:randomUUID(),logical_key:createHash('sha256').update(JSON.stringify(['STN_DISPATCH',sourceRef,lineRef,unit??'AGGREGATE'])).digest(),source_kind:'STN_DISPATCH',source_ref:sourceRef,line_ref:lineRef,unit_id:unit,sku_id:l.skuId,location_id:sourceId,base_qty:qty,available_delta:'-'+qty,from_state:unit?'AVAILABLE':null,to_state:unit?'IN_TRANSIT':null,reason:'Stock transfer dispatch · '+input.numberDisplay,actor_id:a.user.id,payload_digest:changeDigest(key,action,sourceRef,{lineRef,unit,skuId:l.skuId,sourceId,destinationId,qty})};}));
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

type SelectAction='stock_transfers.create'|'stock_transfers.edit';
export async function transferStockOptions(tx:Tx,a:AuthorizedIdentity,action:SelectAction,sourceId:string,destinationId:string,search:string,limit:number,cursor:string|undefined,key:Buffer){
 await transferEndpoints(tx,a,action,sourceId,destinationId);
 const binding=cursorBinding(key,a,'transfer-products',{action,sourceId,destinationId,search,limit}),anchor=decodeCursor(key,binding,cursor);
 const q=transferProducts(a,tx,action).join('inventory_balance as b','b.sku_id','s.id').where('b.location_id',sourceId).where('b.available_qty','>',0).select('b.available_qty');
 if(search){const p=prefixPattern(search);q.where(function(){this.whereRaw("s.item_code_key LIKE lower(?) ESCAPE '!'",[p]).orWhereRaw("lower(f.name) LIKE lower(?) ESCAPE '!'",[p]).orWhere('s.barcode_key',search);});}
 if(anchor)q.whereRaw('(s.item_code_key,s.id) > (?,?::uuid)',anchor);
 const rows=await q.orderBy('s.item_code_key').orderBy('s.id').limit(limit+1) as {sku_id:string;family_id:string;item_code:string;item_code_key:string;product_name:string;serialized:boolean;available_qty:string}[];
 const page=rows.slice(0,limit),last=page.at(-1),units=await transferProductUnits(a,tx,page.map(r=>r.family_id),action);
 const byFamily=new Map<string,{unitId:string;name:string;numerator:string;denominator:string}[]>();for(const u of units){const list=byFamily.get(u.family_id)??[];list.push({unitId:u.unit_id,name:u.name,numerator:String(u.numerator),denominator:String(u.denominator)});byFamily.set(u.family_id,list);}
 return {items:page.map(r=>({skuId:r.sku_id,productName:r.product_name+' · '+r.item_code,serialized:r.serialized,availableQty:quantityText(quantityScaled(String(r.available_qty))),units:byFamily.get(r.family_id)??[]})),nextCursor:rows.length>limit&&last?encodeCursor(key,binding,[last.item_code_key,last.sku_id]):null};
}
export async function transferUnitOptions(tx:Tx,a:AuthorizedIdentity,action:SelectAction,sourceId:string,destinationId:string,skuId:string,search:string,limit:number,cursor:string|undefined,key:Buffer){
 await transferEndpoints(tx,a,action,sourceId,destinationId);
 const product=await transferProducts(a,tx,action).where('s.id',skuId).first();if(!product||!product.serialized)throw absent();
 const binding=cursorBinding(key,a,'transfer-units',{action,sourceId,destinationId,skuId,search,limit}),anchor=decodeCursor(key,binding,cursor);
 const q=tx('inventory_unit as u').where({'u.location_id':sourceId,'u.sku_id':skuId,'u.state':'AVAILABLE'}).select('u.id','u.serial_display','u.serial_key');
 if(search)q.where(function(){this.where('u.serial_key',search.toLowerCase());if(/^[0-9]{15}$/.test(search))this.orWhereExists(tx('inventory_imei as i').whereRaw('i.unit_id=u.id').where('i.imei',search).select('i.unit_id'));});
 if(anchor)q.whereRaw('(u.serial_key,u.id) > (?,?::uuid)',anchor);
 const rows=await q.orderBy('u.serial_key').orderBy('u.id').limit(limit+1) as {id:string;serial_display:string;serial_key:string}[],page=rows.slice(0,limit),last=page.at(-1),imeis=page.length?await tx('inventory_imei').whereIn('unit_id',page.map(r=>r.id)).select('unit_id','imei').orderBy('imei') as {unit_id:string;imei:string}[]:[];
 return {items:page.map(r=>({unitRef:r.id,serialDisplay:r.serial_display,imeis:imeis.filter(i=>i.unit_id===r.id).map(i=>i.imei)})),nextCursor:rows.length>limit&&last?encodeCursor(key,binding,[last.serial_key,last.id]):null};
}
