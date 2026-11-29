/** BE13 US001: strict transient POS quote input; no tax, inventory or posting authority. */
export class SalesInputError extends Error {
 readonly field:string;
 constructor(field:string,message:string){super(message);this.name='SalesInputError';this.field=field;}
}
const MAX=9223372036854775807n;
function invalid(field:string,message:string):never{throw new SalesInputError(field,message);}
function object(value:unknown,allowed:readonly string[],field:string):Record<string,unknown>{
 if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).some(k=>!allowed.includes(k)))throw new SalesInputError(field,'Review the supplied details.');return value as Record<string,unknown>;
}
function uuid(v:unknown,field:string):string{if(typeof v!=='string'||!(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v)))return invalid(field,'Choose a valid record.');return v.toLowerCase();}
function optionalId(v:unknown,field:string){return v===undefined?undefined:uuid(v,field);}
function boundedText(v:unknown,field:string,max:number,multiline=false):string{
 if(typeof v!=='string'||(multiline?/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\p{Surrogate}]/u:/[\u0000-\u001f\u007f-\u009f\p{Surrogate}]/u).test(v))return invalid(field,'Enter valid details.');
 const s=(multiline?v.replace(/\r\n?/g,'\n'):v).trim();if(!s||[...s].length>max)return invalid(field,`Enter between 1 and ${max} characters.`);return s;
}
function optionalText(v:unknown,field:string,max:number,multiline=false){return v===undefined?undefined:boundedText(v,field,max,multiline);}
export function saleMinor(v:unknown,field:string,positive=false):string{
 if(typeof v!=='string'||!/^(0|[1-9][0-9]{0,18})$/.test(v)||BigInt(v)>MAX||positive&&v==='0')return invalid(field,'Enter a valid amount in the supported range.');return v;
}
export function saleQuantity(v:unknown,field='qty'):string{
 if(typeof v!=='string'||!/^(0|[1-9][0-9]{0,11})(?:\.[0-9]{1,6})?$/.test(v))return invalid(field,'Enter a positive quantity with up to six decimal places.');
 const [w='',f='']=v.split('.'),fraction=f.replace(/0+$/,'');if(w==='0'&&!fraction)return invalid(field,'Enter a positive quantity.');return fraction?w+'.'+fraction:w;
}
function day(v:unknown):string{if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v)||v.startsWith('0000-'))return invalid('deliveryDate','Choose a valid delivery date.');const d=new Date(v+'T00:00:00.000Z');if(!Number.isFinite(d.getTime())||d.toISOString().slice(0,10)!==v)return invalid('deliveryDate','Choose a valid delivery date.');return v;}
export type OrdinaryPaymentMode='CASH'|'UPI'|'CARD'|'WALLET';
export type SaleQuoteLineInput={lineKey:string;skuId:string;unitId:string;qty:string;serialUnitRefs:string[];requestedUnitPriceMinor?:string;itemRuleRef?:string};
export type SalePaymentInput={mode:OrdinaryPaymentMode;amountMinor:string;reference?:string};
export type SaleDeliveryDetails={typeId:string;date:string;address:string;instructions?:string;photoStageId?:string};
export type SaleQuoteInput={branchId:string;customerId:string;lines:SaleQuoteLineInput[];billRuleRef?:string;couponCode?:string;placeOfSupplyCode?:string;deliveryRequired:boolean;deliveryDetails?:SaleDeliveryDetails;payments:SalePaymentInput[]};
/** Only canonical request inputs accepted; all money/stock/tax/permission facts are server-owned. */
export function parseSaleQuote(value:unknown):SaleQuoteInput{
 const x=object(value,['branchId','customerId','lines','billRuleRef','couponCode','placeOfSupplyCode','deliveryRequired','deliveryDetails','payments'],'quote');
 if(!Array.isArray(x.lines)||x.lines.length<1||x.lines.length>100)return invalid('lines','Add between 1 and 100 bill items.');
 const keys=new Set<string>(),units=new Set<string>();
 const lines=x.lines.map((raw):SaleQuoteLineInput=>{
  const l=object(raw,['lineKey','skuId','unitId','qty','serialUnitRefs','requestedUnitPriceMinor','itemRuleRef'],'lines');
  const lineKey=boundedText(l.lineKey,'lineKey',120);if(keys.has(lineKey))return invalid('lines','Review duplicate bill items.');keys.add(lineKey);
  const refs=l.serialUnitRefs===undefined?[]:l.serialUnitRefs;if(!Array.isArray(refs)||refs.length>500||units.size+refs.length>500)return invalid('serialUnitRefs','Select up to 500 physical items per bill.');
  const serialUnitRefs=refs.map(v=>{const id=uuid(v,'serialUnitRefs');if(units.has(id))return invalid('serialUnitRefs','This physical item is already added.');units.add(id);return id;}).sort();
  return {lineKey,skuId:uuid(l.skuId,'skuId'),unitId:uuid(l.unitId,'unitId'),qty:saleQuantity(l.qty),serialUnitRefs,...(l.requestedUnitPriceMinor===undefined?{}:{requestedUnitPriceMinor:saleMinor(l.requestedUnitPriceMinor,'requestedUnitPriceMinor')}),...(l.itemRuleRef===undefined?{}:{itemRuleRef:uuid(l.itemRuleRef,'itemRuleRef')})};
 });
 if(typeof x.deliveryRequired!=='boolean')return invalid('deliveryRequired','Choose whether delivery is required.');
 let deliveryDetails:SaleDeliveryDetails|undefined;
 if(x.deliveryRequired){const d=object(x.deliveryDetails,['typeId','date','address','instructions','photoStageId'],'deliveryDetails');deliveryDetails={typeId:uuid(d.typeId,'typeId'),date:day(d.date),address:boundedText(d.address,'address',500,true),...(d.instructions===undefined?{}:{instructions:boundedText(d.instructions,'instructions',1000,true)}),...(d.photoStageId===undefined?{}:{photoStageId:uuid(d.photoStageId,'photoStageId')})};}else if(x.deliveryDetails!==undefined)return invalid('deliveryDetails','Remove delivery details when delivery is not required.');
 if(!Array.isArray(x.payments)||x.payments.length>20)return invalid('payments','Enter up to 20 payment allocations.');
 let paid=0n,wallet=0n;const payments:SalePaymentInput[]=[];
 for(const raw of x.payments){const p=object(raw,['mode','amountMinor','reference'],'payments');if(p.mode!=='CASH'&&p.mode!=='UPI'&&p.mode!=='CARD'&&p.mode!=='WALLET')return invalid('mode','Choose an available payment method.');const amountMinor=saleMinor(p.amountMinor,'amountMinor',true);paid+=BigInt(amountMinor);if(paid>MAX)return invalid('payments','The payment total is outside the supported range.');const reference=optionalText(p.reference,'reference',120);if(p.mode==='WALLET'){if(reference!==undefined)return invalid('reference','Wallet payments do not accept an external reference.');wallet+=BigInt(amountMinor);}else payments.push({mode:p.mode,amountMinor,...(reference===undefined?{}:{reference})});}
 if(wallet)payments.push({mode:'WALLET',amountMinor:String(wallet)});
 const billRuleRef=optionalId(x.billRuleRef,'billRuleRef'),couponCode=optionalText(x.couponCode,'couponCode',120),placeOfSupplyCode=optionalText(x.placeOfSupplyCode,'placeOfSupplyCode',32);
 return {branchId:uuid(x.branchId,'branchId'),customerId:uuid(x.customerId,'customerId'),lines,...(billRuleRef===undefined?{}:{billRuleRef}),...(couponCode===undefined?{}:{couponCode}),...(placeOfSupplyCode===undefined?{}:{placeOfSupplyCode}),deliveryRequired:x.deliveryRequired,...(deliveryDetails===undefined?{}:{deliveryDetails}),payments};
}
