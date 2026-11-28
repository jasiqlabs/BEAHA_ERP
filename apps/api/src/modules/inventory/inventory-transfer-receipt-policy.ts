import {quantityScaled,quantityText} from './inventory-input.ts';
import type {TransferStockLine} from './inventory-transfer-policy.ts';

export type ReceiptScanLine={lineId:string;receivedBaseQty:string;scannedIdentifiers:readonly string[]};
export type ReceiptUnit={unitRef:string;serialDisplay:string;imeis:readonly string[]};
export class ReceiptMismatch extends Error{
 constructor(){super('Receive the full matching transfer quantity and expected physical units.');}
}
const mismatch=():never=>{throw new ReceiptMismatch();};
export function matchTransferReceipt(expected:readonly TransferStockLine[],submitted:readonly ReceiptScanLine[],units:ReadonlyMap<string,ReceiptUnit>){
 if(!expected.length||expected.length>100||expected.length!==submitted.length)return mismatch();
 const supplied=new Map(submitted.map(l=>[l.lineId,l]));
 if(supplied.size!==submitted.length)return mismatch();
 const all=new Set<string>();
 return expected.map(l=>{
  const row=supplied.get(l.lineRef),refs=[...(l.unitRefs??[])].sort(),n=quantityScaled(l.baseQty);
  if(!row||quantityScaled(row.receivedBaseQty)!==n||(refs.length>0&&n!==BigInt(refs.length)*1000000n))return mismatch();
  const lookup=new Map<string,Set<string>>();
  for(const ref of refs){
   const u=units.get(ref);
   if(!u||all.has(ref)||all.size>=500)return mismatch();all.add(ref);
   for(const identifier of [u.serialDisplay,...u.imeis]){
    const k=identifier.trim().toLowerCase(),matches=lookup.get(k)??new Set<string>();matches.add(ref);lookup.set(k,matches);
   }
  }
  const matched=new Set<string>();
  for(const scan of row.scannedIdentifiers){const matches=lookup.get(scan.trim().toLowerCase());if(!matches||matches.size!==1)return mismatch();matched.add([...matches][0]!);}
  if(matched.size!==refs.length)return mismatch();
  return {lineId:l.lineRef,receivedBaseQty:quantityText(n),unitRefs:refs};
 }).sort((a,b)=>a.lineId.localeCompare(b.lineId));
}
export type DispatchJournal={id:string;source_ref?:string;source_kind?:string;line_ref:string;sku_id:string;location_id:string;unit_id:string|null;base_qty:string;available_delta:string;from_state:string|null;to_state:string|null;payload_digest:Buffer};
export function verifyTransferDispatch(expected:readonly TransferStockLine[],sourceId:string,rows:readonly DispatchJournal[]){
 const byLine=new Map<string,DispatchJournal[]>();
 for(const row of rows){const list=byLine.get(row.line_ref)??[];list.push(row);byLine.set(row.line_ref,list);}
 if(byLine.size!==expected.length)return mismatch();
 for(const line of expected){
  const refs=[...(line.unitRefs??[])].sort(),journal=byLine.get(line.lineRef),n=quantityScaled(line.baseQty);
  if(!journal||journal.length!==(refs.length||1)||journal.some(r=>r.location_id!==sourceId||r.sku_id!==line.skuId))return mismatch();
  if(refs.length){
   if(n!==BigInt(refs.length)*1000000n||journal.some(r=>!r.unit_id||quantityScaled(r.base_qty)!==1000000n||r.from_state!=='AVAILABLE'||r.to_state!=='IN_TRANSIT')||journal.map(r=>r.unit_id).sort().some((v,i)=>v!==refs[i]))return mismatch();
  }else if(journal[0]!.unit_id!==null||quantityScaled(journal[0]!.base_qty)!==n||journal[0]!.from_state!==null||journal[0]!.to_state!==null)return mismatch();
  for(const row of journal)if(!row.available_delta.startsWith('-')||quantityScaled(row.available_delta.slice(1))!==quantityScaled(row.base_qty))return mismatch();
 }
}
