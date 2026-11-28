/** BE08 US001 dependency-independent preparation only. Not an exposed DTO or posting service. */
export class PurchaseInputError extends Error {
 readonly field:string;
 constructor(field:string,message:string){super(message);this.name='PurchaseInputError';this.field=field;}
}
const fail=(field:string,message:string):never=>{throw new PurchaseInputError(field,message);};
const SCALE=1000000n,MAX_MONEY=9223372036854775807n,MAX_QTY=999999999999999999n;
function fields(value:unknown,required:readonly string[],optional:readonly string[]=[],field='request'){
 if(!value||typeof value!=='object'||Array.isArray(value))return fail(field,'Review the entered details.');
 const x=value as Record<string,unknown>;
 if(required.some(k=>!Object.hasOwn(x,k))||Object.keys(x).some(k=>!required.includes(k)&&!optional.includes(k)))return fail(field,'Review the entered details.');
 return x;
}
function ref(value:unknown,field:string){
 if(typeof value!=='string'||! /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value))return fail(field,'Select a valid record.');
 return value.toLowerCase();
}
function text(value:unknown,field:string,max:number){
 if(typeof value!=='string')return fail(field,'Enter a valid value.');
 const s=value.trim();if(!s||[...s].length>max||/[\u0000-\u001f\u007f]/u.test(s))return fail(field,'Enter a value within the allowed length.');return s;
}
function optionalText(value:unknown,field:string,max:number){if(value===undefined||value===null||value==='')return null;return text(value,field,max);}
function minor(value:unknown,field:string,positive=false){
 if(typeof value!=='string'||! /^(0|[1-9][0-9]{0,18})$/.test(value))return fail(field,'Enter an amount in exact paise.');
 const n=BigInt(value);if(n>MAX_MONEY||(positive&&n===0n))return fail(field,'Enter an amount within the allowed range.');return n;
}
function quantity(value:unknown){
 if(typeof value!=='string'||! /^(0|[1-9][0-9]{0,11})(?:\.[0-9]{1,6})?$/.test(value))return fail('qty','Enter a positive quantity with up to six decimal places.');
 const [w,f='']=value.split('.'),n=BigInt(w)*SCALE+BigInt(f.padEnd(6,'0'));
 if(n<=0n||n>MAX_QTY)return fail('qty','Enter a positive quantity within the allowed range.');
 const fraction=(n%SCALE).toString().padStart(6,'0').replace(/0+$/,'');return {n,text:(n/SCALE).toString()+(fraction?'.'+fraction:'')};
}
function businessDate(value:unknown){
 if(typeof value!=='string'||! /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(value))return fail('invoiceDate','Enter a valid invoice date.');
 const [year,month,day]=value.split('-').map(Number),leap=year%4===0&&(year%100!==0||year%400===0);
 if(year===0||month<1||month>12||day<1||day>[31,leap?29:28,31,30,31,30,31,31,30,31,30,31][month-1])return fail('invoiceDate','Enter a valid invoice date.');return value;
}
export function parseSupplierBasics(value:unknown){
 const x=fields(value,['name','requestKey'],['mobile','address','contextLocationId','expectedVersion']);
 return {name:text(x.name,'name',120),mobile:optionalText(x.mobile,'mobile',32),address:optionalText(x.address,'address',500),requestKey:ref(x.requestKey,'requestKey'),...(x.contextLocationId===undefined?{}:{contextLocationId:ref(x.contextLocationId,'contextLocationId')}),...(x.expectedVersion===undefined?{}:{expectedVersion:minor(x.expectedVersion,'expectedVersion',true).toString()})};
}
/** Draft-only shape and exact bounds. No authority, tax quote, payment posting, conversion or stock effects. */
export function parsePurchaseDraft(value:unknown,mode:'create'|'edit'='create'){
 const x=fields(value,['supplierId','invoiceNumber','invoiceDate','lines','proposedPayments','requestKey',mode==='create'?'locationId':'expectedVersion']);
 if(!Array.isArray(x.lines)||x.lines.length<1||x.lines.length>100)return fail('lines','Add between 1 and 100 purchase lines.');
 const serials=new Map<string,Set<string>>(),imeis=new Set<string>();let units=0;
 const lines=x.lines.map(raw=>{
  const l=fields(raw,['skuId','unitId','qty','unitCostMinor','discountMinor'],['serials'],'lines'),skuId=ref(l.skuId,'skuId'),unitId=ref(l.unitId,'unitId'),q=quantity(l.qty),cost=minor(l.unitCostMinor,'unitCostMinor'),discount=minor(l.discountMinor,'discountMinor');
  // Compare without rounding fractional-paise gross; D04 owns rounding and lawful tax treatment.
  if(discount*SCALE>q.n*cost)return fail('discountMinor','Discount cannot exceed the entered line amount.');
  const rawUnits=l.serials===undefined?[]:l.serials;if(!Array.isArray(rawUnits))return fail('serials','Review the physical unit details.');
  units+=rawUnits.length;if(units>500)return fail('serials','Enter no more than 500 physical units.');
  const seen=serials.get(skuId)??new Set<string>();serials.set(skuId,seen);
  const physical=rawUnits.map(rawUnit=>{
   const u=fields(rawUnit,['serial','imeis'],[],'serials'),serial=text(u.serial,'serial',120),serialKey=serial.toLowerCase();
   if(seen.has(serialKey))return fail('serial','This serial number is already included.');seen.add(serialKey);
   if(!Array.isArray(u.imeis))return fail('imeis','Review the IMEI numbers.');
   const values=u.imeis.map(v=>{if(typeof v!=='string'||! /^[0-9]{15}$/.test(v))return fail('imeis','Enter a 15-digit IMEI.');if(imeis.has(v))return fail('imeis','This IMEI is already included.');imeis.add(v);return v;});
   return {serial,serialKey,imeis:values};
  });
  return {skuId,unitId,qty:q.text,unitCostMinor:cost.toString(),discountMinor:discount.toString(),serials:physical};
 });
 if(!Array.isArray(x.proposedPayments))return fail('proposedPayments','Review proposed payments.');
 let total=0n;const proposedPayments=x.proposedPayments.map(raw=>{const p=fields(raw,['amountMinor','modeLabel'],['reference'],'proposedPayments'),amount=minor(p.amountMinor,'amountMinor',true);total+=amount;if(total>MAX_MONEY)return fail('proposedPayments','The proposed payment total is too large.');return {amountMinor:amount.toString(),modeLabel:text(p.modeLabel,'modeLabel',80),reference:optionalText(p.reference,'reference',120)};});
 const invoiceNumber=text(x.invoiceNumber,'invoiceNumber',120),invoiceKey=invoiceNumber.toLowerCase();if([...invoiceKey].length>120)return fail('invoiceNumber','Enter an invoice number within the allowed length.');
 return {supplierId:ref(x.supplierId,'supplierId'),invoiceNumber,invoiceKey,invoiceDate:businessDate(x.invoiceDate),lines,proposedPayments,requestKey:ref(x.requestKey,'requestKey'),...(mode==='create'?{locationId:ref(x.locationId,'locationId')}:{expectedVersion:minor(x.expectedVersion,'expectedVersion',true).toString()})};
}
