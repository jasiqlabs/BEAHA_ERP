import type {CustomerMinimal,PosProduct,PosSearchPage,PosCommercialPreview,PosCommercialLine,PosDiscountPage,PosPlaceOption,PosReviewedLine,PosQuoteResult,SaleConfirmed,SaleOperationResult} from '@beaha/contracts';
const MAX=9223372036854775807n;
export class PosResponseError extends Error{constructor(){super('The sales response could not be confirmed. Refresh and try again.');}}
function bad():never{throw new PosResponseError();}
function obj(v:unknown,allowed:readonly string[]){if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).some(k=>!allowed.includes(k)))return bad();return v as Record<string,unknown>;}
function text(v:unknown,max=500){if(typeof v!=='string'||!v.trim()||v.length>max)return bad();return v;}
function ref(v:unknown){const s=text(v,36);if(!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(s))return bad();return s;}
function minor(v:unknown){if(typeof v!=='string'||!/^(0|[1-9][0-9]{0,18})$/.test(v)||BigInt(v)>MAX)return bad();return v;}
function quantity(v:unknown,positive=false){if(typeof v!=='string'||!/^(0|[1-9][0-9]{0,11})(?:\.[0-9]{1,6})?$/.test(v)||positive&&/^0(?:\.0+)?$/.test(v))return bad();return v;}
function list<T>(v:unknown,max:number,parse:(x:unknown)=>T){if(!Array.isArray(v)||v.length>max)return bad();return v.map(parse);}
function unique(a:readonly string[]){if(new Set(a).size!==a.length)return bad();}
function product(v:unknown):PosProduct{const x=obj(v,['skuId','productName','itemCode','barcode','categoryId','categoryName','kind','serialized','baseUnitId','units','sellingPriceMinor','availableQty']);if(x.kind!=='GOODS'&&x.kind!=='SERVICE'||typeof x.serialized!=='boolean'||x.kind==='SERVICE'&&x.serialized)return bad();const units=list(x.units,5000,v=>{const u=obj(v,['unitId','name','numerator','denominator']);const numerator=minor(u.numerator),denominator=minor(u.denominator);if(numerator==='0'||denominator==='0')return bad();return {unitId:ref(u.unitId),name:text(u.name),numerator,denominator};});unique(units.map(u=>u.unitId));const baseUnitId=ref(x.baseUnitId);if(!units.some(u=>u.unitId===baseUnitId&&u.numerator===u.denominator))return bad();const sellingPriceMinor=x.sellingPriceMinor===null?null:minor(x.sellingPriceMinor);if(sellingPriceMinor==='0'||x.kind==='SERVICE'&&x.availableQty!==undefined)return bad();return {skuId:ref(x.skuId),productName:text(x.productName),itemCode:text(x.itemCode),barcode:x.barcode===null?null:text(x.barcode),categoryId:x.categoryId===null?null:ref(x.categoryId),categoryName:x.categoryName===null?null:text(x.categoryName),kind:x.kind,serialized:x.serialized,baseUnitId,units,sellingPriceMinor,...(x.kind==='GOODS'?{availableQty:quantity(x.availableQty)}:{})};}
export function parseSearch(v:unknown):PosSearchPage{const x=obj(v,['items','identifierMatches','scanState','matchesTruncated','nextCursor']),items=list(x.items,50,product),identifierMatches=list(x.identifierMatches,50,v=>{const m=obj(v,['skuId','product','unitRef','serialDisplay']),p=product(m.product),skuId=ref(m.skuId);if(skuId!==p.skuId||(m.unitRef===undefined)!==(m.serialDisplay===undefined)||m.unitRef!==undefined&&!p.serialized)return bad();return {skuId,product:p,...(m.unitRef===undefined?{}:{unitRef:ref(m.unitRef),serialDisplay:text(m.serialDisplay)})};});unique(items.map(i=>i.skuId));unique(identifierMatches.map(m=>JSON.stringify([m.skuId,m.unitRef??null])));if(typeof x.matchesTruncated!=='boolean')return bad();const expected=x.matchesTruncated||identifierMatches.length>1?'CHOOSE':identifierMatches.length===1?'MATCH':'NO_MATCH';if(x.scanState!==expected)return bad();const nextCursor=x.nextCursor===null?null:text(x.nextCursor,4096);if(nextCursor&&(!items.length||!/^[A-Za-z0-9_-]+$/.test(nextCursor)))return bad();return {items,identifierMatches,scanState:expected,matchesTruncated:x.matchesTruncated,nextCursor};}
export function parseCustomer(v:unknown):CustomerMinimal|null{if(v===null)return null;const x=obj(v,['id','name','mobileDisplay']),mobileDisplay=text(x.mobileDisplay,40);if(!/^\+91 •{6}[0-9]{4}$/.test(mobileDisplay))return bad();return {id:ref(x.id),name:text(x.name),mobileDisplay};}
export function parsePreview(v:unknown,keys:readonly string[]):PosCommercialPreview{const x=obj(v,['status','message','lines','grossMinor','discountMinor','netInclusiveMinor','allowedActions']);if(x.status!=='CONFIG_REQUIRED'||!Array.isArray(x.allowedActions)||x.allowedActions.length)return bad();const lines=list(x.lines,100,v=>{const l=obj(v,['lineKey','productLabel','qty','unitLabel','baseQty','unitPriceMinor','grossMinor','itemDiscountMinor','billDiscountMinor','netInclusiveMinor','serials']);const line:PosCommercialLine={lineKey:text(l.lineKey,120),productLabel:text(l.productLabel),qty:quantity(l.qty,true),unitLabel:text(l.unitLabel),baseQty:quantity(l.baseQty,true),unitPriceMinor:minor(l.unitPriceMinor),grossMinor:minor(l.grossMinor),itemDiscountMinor:minor(l.itemDiscountMinor),billDiscountMinor:minor(l.billDiscountMinor),netInclusiveMinor:minor(l.netInclusiveMinor),serials:list(l.serials,500,v=>{const z=obj(v,['serialDisplay','imeis']);const imeis=list(z.imeis,2,v=>{const s=text(v,15);if(!/^\d{15}$/.test(s))return bad();return s;});unique(imeis);return {serialDisplay:text(z.serialDisplay),imeis};})};if(BigInt(line.grossMinor)!==BigInt(line.itemDiscountMinor)+BigInt(line.billDiscountMinor)+BigInt(line.netInclusiveMinor))return bad();return line;});if(lines.length!==keys.length||lines.some((l,i)=>l.lineKey!==keys[i]))return bad();const grossMinor=minor(x.grossMinor),discountMinor=minor(x.discountMinor),netInclusiveMinor=minor(x.netInclusiveMinor);if(BigInt(grossMinor)!==lines.reduce((n,l)=>n+BigInt(l.grossMinor),0n)||BigInt(discountMinor)!==lines.reduce((n,l)=>n+BigInt(l.itemDiscountMinor)+BigInt(l.billDiscountMinor),0n)||BigInt(netInclusiveMinor)!==lines.reduce((n,l)=>n+BigInt(l.netInclusiveMinor),0n))return bad();return {status:'CONFIG_REQUIRED',message:text(x.message),lines,grossMinor,discountMinor,netInclusiveMinor,allowedActions:[]};}
export function rupeesToMinor(value:string):string|null{if(!/^(0|[1-9][0-9]{0,16})(?:\.[0-9]{1,2})?$/.test(value))return null;const [w,f='']=value.split('.'),n=BigInt(w)*100n+BigInt(f.padEnd(2,'0'));return n<=MAX?String(n):null;}
export function displayMinor(v:string){const n=BigInt(v);return '₹'+(n/100n).toLocaleString('en-IN')+'.'+String(n%100n).padStart(2,'0');}
export function positiveQty(v:string){return /^(0|[1-9][0-9]{0,11})(?:\.[0-9]{1,6})?$/.test(v)&&!/^0(?:\.0+)?$/.test(v);}

export function parseDiscountPage(v:unknown):PosDiscountPage{const x=obj(v,['items','nextCursor']),items=list(x.items,50,v=>{const d=obj(v,['id','name']);return {id:ref(d.id),name:text(d.name,160)};});unique(items.map(i=>i.id));const nextCursor=x.nextCursor===null?null:text(x.nextCursor,4096);if(nextCursor&&(!items.length||!/^[A-Za-z0-9_-]+$/.test(nextCursor)))return bad();return {items,nextCursor};}

function placeOptions(v:unknown):PosPlaceOption[]{const options=list(v,40,x=>{const z=obj(x,['code','label']),code=text(z.code,2);if(!/^[0-9]{2}$/.test(code))return bad();return {code,label:text(z.label,120)};});if(!options.length)return bad();unique(options.map(x=>x.code));return options;}
function rounding(v:unknown){if(typeof v!=='string'||! /^(0|-?[1-9][0-9]?)$/.test(v)||BigInt(v)<-50n||BigInt(v)>50n)return bad();return v;}
/** Do not present a reviewed bill unless the server's exact projections
 * reconcile. The browser validates the response, never calculates a tax rule. */
export function parseQuote(v:unknown,keys:readonly string[]):PosQuoteResult{
 if(!v||typeof v!=='object'||Array.isArray(v))return bad();
 const state=(v as Record<string,unknown>).status;
 if(state==='CONFIG_REQUIRED')return parsePreview(v,keys);
 if(state==='PLACE_REQUIRED'){
  const x=obj(v,['status','message','lines','grossMinor','discountMinor','netInclusiveMinor','allowedActions','placeOptions']);
  const {placeOptions:choices,...rest}=x;
  return {...parsePreview({...rest,status:'CONFIG_REQUIRED'},keys),status:'PLACE_REQUIRED',placeOptions:placeOptions(choices)};
 }
 const x=obj(v,['status','classification','lines','grossMinor','discountMinor','taxableMinor','cgstMinor','sgstMinor','igstMinor','taxMinor','roundingMinor','payableMinor','paidMinor','outstandingMinor','fingerprint','expiresAt','issues','allowedActions','placeOfSupplyCode','placeOptions']);
 if(x.status!=='REVIEWED'||x.classification!=='GST'&&x.classification!=='LAWFUL_NON_GST'||!Array.isArray(x.issues)||x.issues.length>1||x.issues.some(v=>v!=='Record a payment before completing this bill.')||!Array.isArray(x.allowedActions)||x.allowedActions.length>1||x.allowedActions.some(a=>a!=='sales.pos.complete'))return bad();
 const lines=list(x.lines,100,v=>{
  const l=obj(v,['lineKey','productLabel','qty','unitLabel','baseQty','unitPriceMinor','grossMinor','itemDiscountMinor','billDiscountMinor','basis','postTaxDiscountMinor','taxableMinor','cgstMinor','sgstMinor','igstMinor','taxMinor','lineTotalMinor','serials']);
  if(l.basis!=='INCLUSIVE'&&l.basis!=='EXCLUSIVE')return bad();
  const line:PosReviewedLine={lineKey:text(l.lineKey,120),productLabel:text(l.productLabel),qty:quantity(l.qty,true),unitLabel:text(l.unitLabel),baseQty:quantity(l.baseQty,true),unitPriceMinor:minor(l.unitPriceMinor),grossMinor:minor(l.grossMinor),itemDiscountMinor:minor(l.itemDiscountMinor),billDiscountMinor:minor(l.billDiscountMinor),basis:l.basis,postTaxDiscountMinor:minor(l.postTaxDiscountMinor),taxableMinor:minor(l.taxableMinor),cgstMinor:minor(l.cgstMinor),sgstMinor:minor(l.sgstMinor),igstMinor:minor(l.igstMinor),taxMinor:minor(l.taxMinor),lineTotalMinor:minor(l.lineTotalMinor),serials:list(l.serials,500,v=>{const z=obj(v,['serialDisplay','imeis']),imeis=list(z.imeis,2,v=>{const s=text(v,15);if(!/^\d{15}$/.test(s))return bad();return s;});unique(imeis);return {serialDisplay:text(z.serialDisplay),imeis};})};
  const g=BigInt(line.grossMinor),d=BigInt(line.itemDiscountMinor)+BigInt(line.billDiscountMinor),post=BigInt(line.postTaxDiscountMinor),base=BigInt(line.taxableMinor),tax=BigInt(line.taxMinor),c=BigInt(line.cgstMinor),s=BigInt(line.sgstMinor),i=BigInt(line.igstMinor),total=BigInt(line.lineTotalMinor);
  if(d>g||post>d||c+s+i!==tax||i>0n&&(c>0n||s>0n)||x.classification==='LAWFUL_NON_GST'&&tax!==0n||base+tax-post!==total||(line.basis==='INCLUSIVE'?g-d!==total:g-d+post!==base))return bad();
  return line;
 });
 if(!lines.length||lines.length!==keys.length||lines.some((l,i)=>l.lineKey!==keys[i]))return bad();
 const grossMinor=minor(x.grossMinor),discountMinor=minor(x.discountMinor),taxableMinor=minor(x.taxableMinor),cgstMinor=minor(x.cgstMinor),sgstMinor=minor(x.sgstMinor),igstMinor=minor(x.igstMinor),taxMinor=minor(x.taxMinor),roundingMinor=rounding(x.roundingMinor),payableMinor=minor(x.payableMinor),paidMinor=minor(x.paidMinor),outstandingMinor=minor(x.outstandingMinor);
 const sum=(k:'grossMinor'|'itemDiscountMinor'|'billDiscountMinor'|'taxableMinor'|'cgstMinor'|'sgstMinor'|'igstMinor'|'taxMinor'|'lineTotalMinor')=>lines.reduce((n,l)=>n+BigInt(l[k]),0n);
 if(BigInt(grossMinor)!==sum('grossMinor')||BigInt(discountMinor)!==sum('itemDiscountMinor')+sum('billDiscountMinor')||BigInt(taxableMinor)!==sum('taxableMinor')||BigInt(cgstMinor)!==sum('cgstMinor')||BigInt(sgstMinor)!==sum('sgstMinor')||BigInt(igstMinor)!==sum('igstMinor')||BigInt(taxMinor)!==sum('taxMinor')||BigInt(payableMinor)!==sum('lineTotalMinor')+BigInt(roundingMinor)||BigInt(payableMinor)%100n!==0n||BigInt(paidMinor)+BigInt(outstandingMinor)!==BigInt(payableMinor))return bad();
 if(x.issues.length&&(x.allowedActions.length||paidMinor!=='0'||payableMinor==='0'))return bad();
 const fingerprint=text(x.fingerprint,100),m=/^v1\.([1-9][0-9]{0,15})\.[0-9a-f]{64}$/.exec(fingerprint),expiresAt=text(x.expiresAt,40);
 if(!m||!Number.isSafeInteger(Number(m[1]))||!Number.isFinite(Date.parse(expiresAt))||Date.parse(expiresAt)!==Number(m[1]))return bad();
 const options=placeOptions(x.placeOptions),placeOfSupplyCode=text(x.placeOfSupplyCode,2);if(!options.some(p=>p.code===placeOfSupplyCode))return bad();
 return {status:'REVIEWED',classification:x.classification,lines,grossMinor,discountMinor,taxableMinor,cgstMinor,sgstMinor,igstMinor,taxMinor,roundingMinor,payableMinor,paidMinor,outstandingMinor,fingerprint,expiresAt,issues:x.issues as string[],allowedActions:x.allowedActions as Array<'sales.pos.complete'>,placeOfSupplyCode,placeOptions:options};
}
export function displaySignedMinor(v:string){const n=BigInt(v);return n<0n?'−'+displayMinor(String(-n)):displayMinor(v);}

export function saleActions(v:unknown):SaleConfirmed['allowedActions']{
 const a=list(v,4,v=>text(v,40));unique(a);if(a.some(k=>!['sales.invoice.view','sales.invoice.print','sales.receipt.view','sales.receipt.print'].includes(k)))return bad();return a as SaleConfirmed['allowedActions'];
}
export function saleAmounts(x:Record<string,unknown>){
 const payableMinor=minor(x.payableMinor),paidMinor=minor(x.paidMinor),outstandingMinor=minor(x.outstandingMinor);if(BigInt(paidMinor)+BigInt(outstandingMinor)!==BigInt(payableMinor))return bad();return {payableMinor,paidMinor,outstandingMinor};
}
/** Optional expected finance facts must never alter the actual paid total. */
export function saleFinanceAmounts(x:Record<string,unknown>,amounts:ReturnType<typeof saleAmounts>){
 if(x.expectedFinanceMinor===undefined&&x.customerOutstandingMinor===undefined)return {};
 const expectedFinanceMinor=minor(x.expectedFinanceMinor),customerOutstandingMinor=minor(x.customerOutstandingMinor);
 if(expectedFinanceMinor==='0'||BigInt(expectedFinanceMinor)+BigInt(customerOutstandingMinor)!==BigInt(amounts.outstandingMinor))return bad();
 return {expectedFinanceMinor,customerOutstandingMinor};
}
export function parseSaleOperation(v:unknown):SaleOperationResult{
 if(v&&typeof v==='object'&&!Array.isArray(v)&&(v as Record<string,unknown>).state==='UNKNOWN'){obj(v,['state']);return {state:'UNKNOWN'};}
 const x=obj(v,['state','saleRef','invoiceDisplay','completedAt','payableMinor','paidMinor','outstandingMinor','receiptDisplays','deliveryOutcome','allowedActions','expectedFinanceMinor','customerOutstandingMinor','financeReceiptDisplay']);if(x.state!=='CONFIRMED'||x.deliveryOutcome!==undefined&&x.deliveryOutcome!=='CONFIRMED')return bad();
 const completedAt=text(x.completedAt,40);if(!Number.isFinite(Date.parse(completedAt)))return bad();
 const receiptDisplays=list(x.receiptDisplays,20,v=>text(v,160));unique(receiptDisplays);const amounts=saleAmounts(x),finance=saleFinanceAmounts(x,amounts);if((amounts.paidMinor==='0')!==(!receiptDisplays.length))return bad();
 const financeReceiptDisplay=finance.expectedFinanceMinor===undefined?undefined:text(x.financeReceiptDisplay,160);if(financeReceiptDisplay===undefined&&x.financeReceiptDisplay!==undefined||financeReceiptDisplay!==undefined&&(receiptDisplays.includes(financeReceiptDisplay)||receiptDisplays.length>=20))return bad();
 return {state:'CONFIRMED',saleRef:ref(x.saleRef),invoiceDisplay:text(x.invoiceDisplay,160),completedAt,...amounts,...finance,...(financeReceiptDisplay===undefined?{}:{financeReceiptDisplay}),receiptDisplays,...(x.deliveryOutcome==='CONFIRMED'?{deliveryOutcome:'CONFIRMED' as const}:{}),allowedActions:saleActions(x.allowedActions)};
}
