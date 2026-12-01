import {FormInputFault} from '../../shared/api.ts';
import type {InventoryInwardOption,InventoryUnitOption,InventoryInwardLine} from '@beaha/contracts';
export type PhysicalDraft={serial:string;imeis:string;photoStageId?:string;expiresAt?:string};
export type LineDraft={key:number;product:InventoryInwardOption;unitId:string;qty:string;physical:PhysicalDraft[]};
const SCALE=1000000n,MAX=999999999999999999n;
export function converted(qty:string,unit:InventoryUnitOption|undefined):{value:string;count:bigint|null}|null{
 if(!unit||!/^(?:0|[1-9][0-9]{0,11})(?:\.[0-9]{1,6})?$/.test(qty))return null;
 const [w,f='']=qty.split('.'),n=(BigInt(w)*SCALE+BigInt(f.padEnd(6,'0')))*BigInt(unit.numerator),d=BigInt(unit.denominator);
 if(d<=0n||n%d!==0n)return null;
 const base=n/d;if(base<=0n||base>MAX)return null;
 const rest=(base%SCALE).toString().padStart(6,'0').replace(/0+$/,'');
 return {value:(base/SCALE).toString()+(rest?'.'+rest:''),count:base%SCALE===0n?base/SCALE:null};
}
export function prepareDraft(lines:LineDraft[],reason:string):{lines:InventoryInwardLine[];reason:string}{
 const fail=(message:string):never=>{throw new FormInputFault(message);};
 if(!reason.trim()||[...reason.trim()].length>500||/[\u0000-\u001f\u007f]/u.test(reason.trim()))return fail('Enter a reason, up to 500 characters.');
 if(!lines.length||lines.length>100)return fail('Add between 1 and 100 stock lines.');
 if(lines.reduce((n,l)=>n+l.physical.length,0)>500)return fail('Enter no more than 500 physical units per stock entry.');
 const imeis=new Set<string>(),serials=new Map<string,Set<string>>();
 return {reason:reason.trim(),lines:lines.map(l=>{
  const unit=l.product.units.find(u=>u.unitId===l.unitId),base=converted(l.qty,unit);
  if(!base)return fail('Enter a positive, exactly convertible quantity within the allowed range (up to six decimal places).');
  if(l.product.serialized&&(base.count!==BigInt(l.physical.length)||base.count===0n))return fail('Enter exactly one serial record per base unit.');
  if(!l.product.serialized&&l.physical.length)return fail('Remove serial records from non-serialized goods.');
  const seen=serials.get(l.product.skuId)??new Set<string>();serials.set(l.product.skuId,seen);
  const newUnits=l.physical.map(u=>{
   const serial=u.serial.trim(),key=serial.toLowerCase();
   if(!serial||[...serial].length>120||/[\u0000-\u001f\u007f]/u.test(serial))return fail('Enter a valid serial number for every physical unit.');
   if(seen.has(key))return fail('This serial number is already included.');seen.add(key);
   const values=u.imeis.split(/[\s,]+/).filter(Boolean);
   for(const v of values){if(!/^[0-9]{15}$/.test(v))return fail('Enter a 15-digit IMEI.');if(imeis.has(v))return fail('This IMEI is already included.');imeis.add(v);}
   if(u.photoStageId&&(!u.expiresAt||Date.parse(u.expiresAt)<=Date.now()))return fail('A selected photo has expired. Upload it again or remove it before confirming.');
   return {serial,imeis:values,...(u.photoStageId?{photoStageId:u.photoStageId}:{})};
  });
  return {skuId:l.product.skuId,unitId:l.unitId,qty:l.qty,...(l.product.serialized?{newUnits}:{})};
 })};
}
