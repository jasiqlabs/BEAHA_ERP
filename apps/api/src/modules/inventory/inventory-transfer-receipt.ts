import {createHash,randomUUID} from 'node:crypto';
import {id,invalid,requireActions,nextVersion,stale,changeDigest} from '../identity/public.ts';
import type {Tx,AuthorizedIdentity} from '../identity/public.ts';
import {transferEndpoints} from '../locations/public.ts';
import {ApiFault} from '../../platform/http-fault.ts';
import {parse,mapStockWriteError} from './inventory-inward-service.ts';
import {quantityScaled,quantityText} from './inventory-input.ts';
import type {TransferStockLine} from './inventory-transfer-policy.ts';
import {transferDocumentUnits} from './inventory-transfer-stock.ts';
import {matchTransferReceipt,verifyTransferDispatch,ReceiptMismatch} from './inventory-transfer-receipt-policy.ts';
import type {ReceiptScanLine,DispatchJournal} from './inventory-transfer-receipt-policy.ts';
const action='stock_transfers.receive';
const mismatch=()=>new ApiFault(409,{code:'TRANSFER_RECEIPT_MISMATCH',field:'lines',message:'Receive the full matching quantity and expected physical units for every transfer line.'});
function checked<T>(fn:()=>T):T{try{return parse(fn);}catch(e){if(e instanceof ReceiptMismatch)throw mismatch();throw e;}}
const scaled=(s:string)=>/^0(?:\.0{1,6})?$/.test(s)?0n:parse(()=>quantityScaled(s));
export type MatchedReceipt=ReturnType<typeof matchTransferReceipt>;
type Balance={location_id:string;sku_id:string;available_qty:string;version:string};
type Unit={id:string;sku_id:string;state:string;location_id:string|null;transit_ref:string|null;transit_line_ref:string|null;transit_source_id:string|null;transit_destination_id:string|null;version:string};
/** Caller must hold the authorized document and destination scope. Lookup only its immutable expected set. */
export async function canonicalTransferReceipt(tx:Tx,a:AuthorizedIdentity,expected:readonly TransferStockLine[],submitted:readonly ReceiptScanLine[]){
 requireActions(a,'stock_transfers.view',action);
 const units=await transferDocumentUnits(tx,a,expected.flatMap(l=>[...(l.unitRefs??[])]));
 return checked(()=>matchTransferReceipt(expected,submitted,units));
}
/** BE07 owns the entire receipt transition, in the caller's locked STN transaction.
 * Receive uses historical dispatch facts, not current catalog eligibility or source-stock permissions. */
export async function receiveTransferStock(tx:Tx,a:AuthorizedIdentity,input:{sourceRef:string;numberDisplay:string;sourceId:string;destinationId:string;lines:readonly TransferStockLine[];matched:MatchedReceipt},key:Buffer){
 requireActions(a,'stock_transfers.view',action);
 const sourceRef=id(input.sourceRef,'transfer');
 if(!/^STN-[1-9][0-9]{0,18}$/.test(input.numberDisplay)||!input.lines.length||input.lines.length>100)throw invalid('transfer','Review the original transfer.');
 const endpoints=await transferEndpoints(tx,a,action,input.sourceId,input.destinationId);
 const sourceId=endpoints.source.id,destinationId=endpoints.destination.id;
 const expected=new Map(input.lines.map(l=>[l.lineRef,l]));
 const match=new Map(input.matched.map(l=>[l.lineId,l]));
 if(expected.size!==input.lines.length||match.size!==expected.size||match.size!==input.matched.length)throw mismatch();
 const deltas=new Map<string,bigint>(),physical=new Map<string,{lineRef:string;skuId:string}>();
 for(const l of input.lines){
  const row=match.get(l.lineRef),refs=[...(l.unitRefs??[])].sort(),n=checked(()=>quantityScaled(l.baseQty));
  if(!row||checked(()=>quantityScaled(row.receivedBaseQty))!==n||row.unitRefs.length!==refs.length||row.unitRefs.some((u,i)=>u!==refs[i])||(refs.length>0&&n!==BigInt(refs.length)*1000000n))throw mismatch();
  deltas.set(l.skuId,(deltas.get(l.skuId)??0n)+n);
  for(const ref of refs){if(physical.has(ref)||physical.size>=500)throw mismatch();physical.set(ref,{lineRef:l.lineRef,skuId:l.skuId});}
 }
 const prior=await tx('inventory_movement').where({source_ref:sourceRef,source_kind:'STN_RECEIPT'}).first('id');
 if(prior)throw new ApiFault(409,{code:'TRANSFER_ALREADY_RECEIVED',message:'This transfer was already received. Refresh its current status.'});
 const dispatch=await tx<DispatchJournal>('inventory_movement').where({source_ref:sourceRef,source_kind:'STN_DISPATCH'}).select('id','line_ref','sku_id','location_id','unit_id','base_qty','available_delta','from_state','to_state','payload_digest').limit(601);
 checked(()=>verifyTransferDispatch(input.lines,sourceId,dispatch));
 const skuIds=[...deltas.keys()].sort(),unitIds=[...physical.keys()].sort();
 try{
  await tx('inventory_balance').insert(skuIds.map(skuId=>({location_id:destinationId,sku_id:skuId,available_qty:'0'}))).onConflict(['location_id','sku_id']).ignore();
  const balances=await tx<Balance>('inventory_balance').where({location_id:destinationId}).whereIn('sku_id',skuIds).orderBy('sku_id').forUpdate().select('sku_id','available_qty','version');
  if(balances.length!==skuIds.length)throw mismatch();
  const revisions=balances.map(b=>({b,qty:checked(()=>quantityText(scaled(String(b.available_qty))+deltas.get(b.sku_id)!)),version:nextVersion(String(b.version))}));
  const units=unitIds.length?await tx<Unit>('inventory_unit').whereIn('id',unitIds).orderBy('id').forUpdate().select('*'):[];
  if(units.length!==unitIds.length||units.some(u=>u.state!=='IN_TRANSIT'||u.location_id!==null||u.transit_ref!==sourceRef||u.transit_line_ref!==physical.get(u.id)?.lineRef||u.transit_source_id!==sourceId||u.transit_destination_id!==destinationId||u.sku_id!==physical.get(u.id)?.skuId))throw mismatch();
  if(units.length){
   const values=units.map(()=> '(?::uuid,?::uuid,?::uuid,?::bigint,?::bigint)').join(',');
   const changed=await tx.raw("UPDATE inventory_unit u SET state='AVAILABLE',location_id=?::uuid,transit_ref=NULL,transit_line_ref=NULL,transit_source_id=NULL,transit_destination_id=NULL,version=v.new_version,updated_at=clock_timestamp() FROM (VALUES "+values+") AS v(id,sku_id,line_ref,old_version,new_version) WHERE u.id=v.id AND u.sku_id=v.sku_id AND u.state='IN_TRANSIT' AND u.location_id IS NULL AND u.transit_ref=?::uuid AND u.transit_line_ref=v.line_ref AND u.transit_source_id=?::uuid AND u.transit_destination_id=?::uuid AND u.version=v.old_version",[destinationId,...units.flatMap(u=>[u.id,u.sku_id,physical.get(u.id)!.lineRef,u.version,nextVersion(String(u.version))]),sourceRef,sourceId,destinationId]);
   if(changed.rowCount!==units.length)throw mismatch();
  }
  const values=revisions.map(()=> '(?::uuid,?::numeric,?::bigint,?::bigint)').join(',');
  const changed=await tx.raw('UPDATE inventory_balance b SET available_qty=v.qty,version=v.new_version FROM (VALUES '+values+') AS v(sku_id,qty,old_version,new_version) WHERE b.location_id=?::uuid AND b.sku_id=v.sku_id AND b.version=v.old_version',[...revisions.flatMap(v=>[v.b.sku_id,v.qty,v.b.version,v.version]),destinationId]);
  if(changed.rowCount!==revisions.length)throw stale();
  const journal=input.lines.flatMap(l=>((l.unitRefs??[]).length?[...(l.unitRefs??[])]:[null]).map(unit=>{const qty=unit?'1':checked(()=>quantityText(quantityScaled(l.baseQty)));return {id:randomUUID(),logical_key:createHash('sha256').update(JSON.stringify(['STN_RECEIPT',sourceRef,l.lineRef,unit??'AGGREGATE'])).digest(),source_kind:'STN_RECEIPT',source_ref:sourceRef,line_ref:l.lineRef,unit_id:unit,sku_id:l.skuId,location_id:destinationId,base_qty:qty,available_delta:qty,from_state:unit?'IN_TRANSIT':null,to_state:unit?'AVAILABLE':null,reason:'Stock transfer receipt · '+input.numberDisplay,actor_id:a.user.id,payload_digest:changeDigest(key,action,sourceRef,{lineRef:l.lineRef,unit,skuId:l.skuId,sourceId,destinationId,qty})};}));
  await tx('inventory_movement').insert(journal);
  return {lines:input.lines.map(l=>({lineRef:l.lineRef,movementRefs:journal.filter(m=>m.line_ref===l.lineRef).map(m=>m.id)}))};
 }catch(e){if(e&&typeof e==='object'&&'code'in e&&e.code==='23505'&&'constraint'in e&&['inventory_movement_identity','inventory_logical_key_unique'].includes(String(e.constraint)))throw new ApiFault(409,{code:'TRANSFER_ALREADY_RECEIVED',message:'Refresh the transfer before receiving again.'});return mapStockWriteError(e);}
}
