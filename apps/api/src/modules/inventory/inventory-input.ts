/** BE-07 US-001 — authoritative inward input shape and exact quantity checks.
 * Product identity/conversion, family-level serial uniqueness and scope remain transactional.
 */
export class InventoryInputError extends Error {
 readonly field:string;
 constructor(field:string,message:string){super(message);this.name='InventoryInputError';this.field=field;}
}
function invalid(field:string,message:string):never{throw new InventoryInputError(field,message);}
export const MAX_ENTRY_LINES=100,MAX_ENTRY_UNITS=500;
const SCALE=1000000n;
export const MAX_SCALED_QUANTITY=999999999999999999n;
function fields(value:unknown,required:readonly string[],optional:readonly string[]=[],field='request'){
 if(!value||typeof value!=='object'||Array.isArray(value))return invalid(field,'Review the entered stock details.');
 const x=value as Record<string,unknown>;
 if(required.some(k=>!Object.hasOwn(x,k))||Object.keys(x).some(k=>!required.includes(k)&&!optional.includes(k)))return invalid(field,'Review the entered stock details.');
 return x;
}
function ref(value:unknown,field:string){
 if(typeof value!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value))return invalid(field,'Select a valid record.');
 return value.toLowerCase();
}
function text(value:unknown,field:string,max:number){
 if(typeof value!=='string')return invalid(field,'Enter a valid value.');
 const s=value.trim();
 if(!s||[...s].length>max||/[\u0000-\u001f\u007f]/u.test(s))return invalid(field,'Enter a value within the allowed length.');
 return s;
}
export function quantityScaled(value:unknown):bigint{
 if(typeof value!=='string'||!/^(?:0|[1-9][0-9]{0,11})(?:\.[0-9]{1,6})?$/.test(value))return invalid('quantity','Enter a positive quantity with up to six decimal places.');
 const [w,f='']=value.split('.');
 const n=BigInt(w)*SCALE+BigInt(f.padEnd(6,'0'));
 if(n<=0n||n>MAX_SCALED_QUANTITY)return invalid('quantity','Enter a positive quantity within the allowed range.');
 return n;
}
export function quantityText(n:bigint):string{
 if(n<0n||n>MAX_SCALED_QUANTITY)return invalid('quantity','The stock quantity is outside the allowed range.');
 const fraction=(n%SCALE).toString().padStart(6,'0').replace(/0+$/,'');
 return (n/SCALE).toString()+(fraction?'.'+fraction:'');
}
export function serialIdentity(value:unknown){
 const serial=text(value,'serial',120);
 return {serial,serialKey:serial.toLowerCase()};
}
export function imeiIdentity(value:unknown){
 if(typeof value!=='string'||!/^[0-9]{15}$/.test(value))return invalid('imei','Enter a 15-digit IMEI.');
 return value;
}
export type NewUnit={serial:string;serialKey:string;imeis:string[];photoStageId?:string};
export type InwardLine={skuId:string;unitId:string;qty:string;newUnits:NewUnit[]};
export type InwardEntry={locationId:string;requestKey:string;reason:string;lines:InwardLine[]};
export function parseInwardEntry(body:unknown):InwardEntry{
 const x=fields(body,['locationId','requestKey','reason','lines']);
 if(!Array.isArray(x.lines)||!x.lines.length||x.lines.length>MAX_ENTRY_LINES)return invalid('lines','Add between 1 and 100 stock lines.');
 const seenImei=new Set<string>(),seenStages=new Set<string>(),seenSkuSerial=new Map<string,Set<string>>();
 let unitCount=0;
 const lines=x.lines.map(raw=>{
  const l=fields(raw,['skuId','unitId','qty'],['newUnits'],'lines'),skuId=ref(l.skuId,'skuId'),unitId=ref(l.unitId,'unitId'),qty=quantityText(quantityScaled(l.qty));
  const units=l.newUnits===undefined?[]:l.newUnits;
  if(!Array.isArray(units))return invalid('newUnits','Review the physical units.');
  unitCount+=units.length;
  if(unitCount>MAX_ENTRY_UNITS)return invalid('newUnits','Enter no more than 500 physical units per stock entry.');
  const serials=seenSkuSerial.get(skuId)??new Set<string>();seenSkuSerial.set(skuId,serials);
  const newUnits=units.map((rawUnit):NewUnit=>{
   const u=fields(rawUnit,['serial','imeis'],['photoStageId'],'newUnits'),{serial,serialKey}=serialIdentity(u.serial);
   if(serials.has(serialKey))return invalid('serial','This serial number is already included.');
   serials.add(serialKey);
   if(!Array.isArray(u.imeis))return invalid('imei','Review the IMEI numbers.');
   const imeis=u.imeis.map(rawImei=>{
    const v=imeiIdentity(rawImei);
    if(seenImei.has(v))return invalid('imei','This IMEI is already included.');
    seenImei.add(v);return v;
   }).sort();
   const stage=Object.hasOwn(u,'photoStageId')?ref(u.photoStageId,'photoStageId'):undefined;
   if(stage&&seenStages.has(stage))return invalid('photoStageId','Use each uploaded photo only once.');
   if(stage)seenStages.add(stage);
   return {serial,serialKey,imeis,...(stage?{photoStageId:stage}:{})};
  });
  return {skuId,unitId,qty,newUnits};
 });
 return {locationId:ref(x.locationId,'locationId'),requestKey:ref(x.requestKey,'requestKey'),reason:text(x.reason,'reason',500),lines};
}
/** Called only with actual BE05 locked identity and exact converted base quantity. */
export function validateInwardLine(line:InwardLine,identity:{kind:'GOODS'|'SERVICE';active:boolean;serialized:boolean;familyId:string},baseQty:string){
 if(!identity.active)return invalid('product','Choose an active product.');
 if(identity.kind!=='GOODS')return invalid('product','Services do not require physical stock.');
 const scaled=quantityScaled(baseQty);
 if(identity.serialized){
  if(scaled%SCALE!==0n||scaled/SCALE!==BigInt(line.newUnits.length))return invalid('newUnits','Enter exactly one physical unit for each converted base unit.');
 }else if(line.newUnits.length)return invalid('newUnits','This item does not use serial tracking.');
 return {familyId:identity.familyId,baseQty:quantityText(scaled)};
}

export type OutwardLine={skuId:string;unitId:string;qty:string;selectedUnitIds:string[]};
export type OutwardEntry={locationId:string;requestKey:string;reason:string;lines:OutwardLine[]};
export function parseOutwardEntry(body:unknown):OutwardEntry{
 const x=fields(body,['locationId','requestKey','reason','lines']);
 if(!Array.isArray(x.lines)||!x.lines.length||x.lines.length>MAX_ENTRY_LINES)return invalid('lines','Add between 1 and 100 stock lines.');
 const selected=new Set<string>();let count=0;
 const lines=x.lines.map(raw=>{
  const l=fields(raw,['skuId','unitId','qty'],['selectedUnitIds'],'lines');
  const ids=l.selectedUnitIds===undefined?[]:l.selectedUnitIds;
  if(!Array.isArray(ids))return invalid('selectedUnitIds','Select available physical units.');
  count+=ids.length;if(count>MAX_ENTRY_UNITS)return invalid('selectedUnitIds','Select no more than 500 physical units per stock entry.');
  const selectedUnitIds=ids.map(value=>{const id=ref(value,'selectedUnitIds');if(selected.has(id))return invalid('selectedUnitIds','Select each physical unit only once.');selected.add(id);return id;}).sort();
  return {skuId:ref(l.skuId,'skuId'),unitId:ref(l.unitId,'unitId'),qty:quantityText(quantityScaled(l.qty)),selectedUnitIds};
 });
 return {locationId:ref(x.locationId,'locationId'),requestKey:ref(x.requestKey,'requestKey'),reason:text(x.reason,'reason',500),lines};
}
export function validateOutwardLine(line:OutwardLine,identity:{kind:'GOODS'|'SERVICE';active:boolean;serialized:boolean},baseQty:string){
 if(!identity.active||identity.kind!=='GOODS')return invalid('product','Choose active physical goods.');
 const n=quantityScaled(baseQty);
 if(identity.serialized){if(n%SCALE!==0n||n/SCALE!==BigInt(line.selectedUnitIds.length))return invalid('selectedUnitIds','Select exactly one available physical unit for each base unit.');}
 else if(line.selectedUnitIds.length)return invalid('selectedUnitIds','This product uses quantity tracking, not serial tracking.');
 return quantityText(n);
}
