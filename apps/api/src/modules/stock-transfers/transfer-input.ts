import {id,invalid} from '../identity/public.ts';
export function exact(v:unknown,required:readonly string[],optional:readonly string[]=[]){if(!v||typeof v!=='object'||Array.isArray(v))throw invalid('request','Review the transfer details.');const x=v as Record<string,unknown>;if(required.some(k=>!Object.hasOwn(x,k))||Object.keys(x).some(k=>!required.includes(k)&&!optional.includes(k)))throw invalid('request','Review the transfer details.');return x;}
export function revision(v:unknown){if(typeof v!=='string'||! /^[1-9][0-9]{0,18}$/.test(v)||BigInt(v)>9223372036854775807n)throw invalid('expectedVersion','Refresh the transfer before continuing.');return v;}
export function transferLines(v:unknown){
 if(!Array.isArray(v)||!v.length||v.length>100)throw invalid('lines','Add between 1 and 100 transfer lines.');
 const units=new Set<string>();return v.map(raw=>{const l=exact(raw,['skuId','unitId','qty'],['unitRefs']);if(typeof l.qty!=='string'||! /^(?:0|[1-9][0-9]{0,11})(?:\.[0-9]{1,6})?$/.test(l.qty)||!/[1-9]/.test(l.qty))throw invalid('qty','Enter a positive quantity with up to six decimal places.');
 const q=l.qty.includes('.')?l.qty.replace(/0+$/,'').replace(/\.$/,''):l.qty;
 const values=l.unitRefs===undefined?[]:l.unitRefs;if(!Array.isArray(values)||values.length>500)throw invalid('unitRefs','Select up to 500 physical units.');
 const unitRefs=values.map(v=>{const u=id(v,'unitRefs');if(units.has(u)||units.size>=500)throw invalid('unitRefs','Select each physical unit only once, up to 500 units.');units.add(u);return u;}).sort();
 return {skuId:id(l.skuId,'skuId'),unitId:id(l.unitId,'unitId'),qty:q,unitRefs};});
}
export function createTransfer(v:unknown){const x=exact(v,['sourceId','destinationId','lines','requestKey']);const sourceId=id(x.sourceId,'sourceId'),destinationId=id(x.destinationId,'destinationId');if(sourceId===destinationId)throw invalid('destinationId','Choose a different destination.');return {sourceId,destinationId,lines:transferLines(x.lines),requestKey:id(x.requestKey,'requestKey')};}
export function editTransfer(v:unknown){const x=exact(v,['lines','expectedVersion','requestKey']);return {lines:transferLines(x.lines),expectedVersion:revision(x.expectedVersion),requestKey:id(x.requestKey,'requestKey')};}
export function dispatchTransfer(v:unknown){const x=exact(v,['expectedVersion','requestKey']);return {expectedVersion:revision(x.expectedVersion),requestKey:id(x.requestKey,'requestKey')};}

export function receiveTransfer(v:unknown){
 const x=exact(v,['expectedVersion','requestKey','lines']);
 if(!Array.isArray(x.lines)||!x.lines.length||x.lines.length>100)throw invalid('lines','Review all transfer lines.');
 const seen=new Set<string>();let count=0;
 const lines=x.lines.map(raw=>{
  const l=exact(raw,['lineId','receivedBaseQty'],['scannedIdentifiers']),lineId=id(l.lineId,'lineId');
  if(seen.has(lineId))throw invalid('lines','Include every transfer line exactly once.');seen.add(lineId);
  if(typeof l.receivedBaseQty!=='string'||!/^(?:0|[1-9][0-9]{0,11})(?:\.[0-9]{1,6})?$/.test(l.receivedBaseQty)||!/[1-9]/.test(l.receivedBaseQty))throw invalid('receivedBaseQty','Enter the full received quantity.');
  const receivedBaseQty=l.receivedBaseQty.includes('.')?l.receivedBaseQty.replace(/0+$/,'').replace(/\.$/,''):l.receivedBaseQty;
  const rawIds=l.scannedIdentifiers===undefined?[]:l.scannedIdentifiers;
  if(!Array.isArray(rawIds)||(count+=rawIds.length)>2000)throw invalid('scannedIdentifiers','Review the scanned physical units.');
  const scannedIdentifiers=[...new Set(rawIds.map(v=>{
   if(typeof v!=='string'||!v.trim()||[...v.trim()].length>120||/[\u0000-\u001f\u007f]/u.test(v))throw invalid('scannedIdentifiers','Enter a valid serial or IMEI.');
   return v.trim().toLowerCase();
  }))].sort();
  return {lineId,receivedBaseQty,scannedIdentifiers};
 }).sort((a,b)=>a.lineId.localeCompare(b.lineId));
 return {expectedVersion:revision(x.expectedVersion),requestKey:id(x.requestKey,'requestKey'),lines};
}
