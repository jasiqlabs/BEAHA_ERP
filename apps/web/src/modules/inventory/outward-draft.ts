import {FormInputFault} from '../../shared/api.ts';
import type {InventoryEligibleUnit,InventoryOutwardOption,InventoryOutwardLine} from '@beaha/contracts';
import {converted} from './inward-draft.ts';
export type OutwardDraft={key:number;product:InventoryOutwardOption;unitId:string;qty:string;selected:InventoryEligibleUnit[]};
function scaled(q:string){const [w,f='']=q.split('.');return BigInt(w)*1000000n+BigInt(f.padEnd(6,'0'));}
export function prepareOutwardDraft(lines:OutwardDraft[],reason:string):{lines:InventoryOutwardLine[];reason:string}{
 const fail=(m:string):never=>{throw new FormInputFault(m);};
 if(!reason.trim()||[...reason.trim()].length>500||/[\u0000-\u001f\u007f]/u.test(reason.trim()))return fail('Enter a reason, up to 500 characters.');
 if(!lines.length||lines.length>100)return fail('Add between 1 and 100 stock lines.');
 if(lines.reduce((n,l)=>n+l.selected.length,0)>500)return fail('Select no more than 500 physical units.');
 const units=new Set<string>(),totals=new Map<string,bigint>();
 return {reason:reason.trim(),lines:lines.map(l=>{
  const base=converted(l.qty,l.product.units.find(u=>u.unitId===l.unitId));
  if(!base)return fail('Enter a positive, exactly convertible quantity within the allowed range.');
  const sum=(totals.get(l.product.skuId)??0n)+scaled(base.value);totals.set(l.product.skuId,sum);
  if(sum>scaled(l.product.availableQty))return fail('Not enough available stock. Refresh stock and review the quantities.');
  if(l.product.serialized&&(base.count!==BigInt(l.selected.length)||base.count===0n))return fail('Select exactly one available physical unit per base unit.');
  if(!l.product.serialized&&l.selected.length)return fail('This item uses quantity tracking, not serial tracking.');
  const selectedUnitIds=l.selected.map(u=>{if(units.has(u.unitRef))return fail('Select each physical unit only once.');units.add(u.unitRef);return u.unitRef;});
  return {skuId:l.product.skuId,unitId:l.unitId,qty:l.qty,...(l.product.serialized?{selectedUnitIds}:{})};
 })};
}
