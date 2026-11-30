import type {PurchaseReturnInvoiceCandidate,PurchaseReturnInvoiceCandidates,PurchaseReturnEligibleUnit,PurchaseReturnEligibleLine,PurchaseReturnEligibleDetail,PurchaseReturnSelection,PurchaseReturnReviewInput,PurchaseReturnReviewResult} from '@beaha/contracts';
import {array,bad,boolean,params,read,record,segment,string,write} from '../identity/admin-api.ts';
function uuid(v:unknown){const s=string(v);if(!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(s))return bad();return s.toLowerCase();}
function label(v:unknown,max=500){const s=string(v);if(!s.trim()||[...s].length>max||/[\u0000-\u001f\u007f]/u.test(s))return bad();return s;}
function minor(v:unknown){const s=string(v);if(!/^(0|[1-9][0-9]{0,18})$/.test(s)||BigInt(s)>9223372036854775807n)return bad();return s;}
function day(v:unknown){const s=string(v);if(!/^\d{4}-\d{2}-\d{2}$/.test(s)||s.startsWith('0000-'))return bad();const d=new Date(s+'T00:00:00Z');if(!Number.isFinite(+d)||d.toISOString().slice(0,10)!==s)return bad();return s;}
export function scaledQuantity(v:unknown):bigint|null{if(typeof v!=='string'||!/^(0|[1-9][0-9]{0,11})(?:\.[0-9]{1,6})?$/.test(v))return null;const [w='0',f='']=v.split('.');return BigInt(w)*1000000n+BigInt(f.padEnd(6,'0'));}
export function quantityText(v:bigint){const f=String(v%1000000n).padStart(6,'0').replace(/0+$/,'');return String(v/1000000n)+(f?'.'+f:'');}
function qty(v:unknown,positive=false){const n=scaledQuantity(v);if(n===null||positive&&n===0n)return bad();return quantityText(n);}
function distinct(v:string[]){return new Set(v).size===v.length;}
function candidate(v:unknown):PurchaseReturnInvoiceCandidate{const x=record(v);return {purchaseRef:uuid(x.purchaseRef),invoiceDisplay:label(x.invoiceDisplay,120),invoiceDate:day(x.invoiceDate),supplierName:label(x.supplierName,120),...(x.payableMinor!==undefined?{payableMinor:minor(x.payableMinor)}:{})};}
export function parsePurchaseReturnCandidates(v:unknown,cost:boolean):PurchaseReturnInvoiceCandidates{const x=record(v),items=array(x.items,candidate);if(items.length>50||!distinct(items.map(i=>i.purchaseRef))||items.some(i=>(i.payableMinor!==undefined)!==cost))return bad();return {items};}
function unit(v:unknown):PurchaseReturnEligibleUnit{const x=record(v),imeis=array(x.imeis,v=>label(v,32));if(imeis.length>2||!distinct(imeis)||imeis.some(im=>!/^[0-9]{15}$/.test(im)))return bad();return {unitRef:uuid(x.unitRef),serialDisplay:label(x.serialDisplay,160),imeis};}
function line(v:unknown):PurchaseReturnEligibleLine{
 const x=record(v),sourceLineId=uuid(x.sourceLineId),kind=x.kind,serialized=boolean(x.serialized),originalBaseQty=qty(x.originalBaseQty,true),remainingBaseQty=qty(x.remainingBaseQty),eligibleBaseQty=qty(x.eligibleBaseQty),eligibleUnits=array(x.eligibleUnits,unit),available=x.currentAvailableBaseQty===undefined?undefined:qty(x.currentAvailableBaseQty);
 const original=scaledQuantity(originalBaseQty)!,remaining=scaledQuantity(remainingBaseQty)!,eligible=scaledQuantity(eligibleBaseQty)!,current=available===undefined?undefined:scaledQuantity(available)!;
 if(kind!=='GOODS'&&kind!=='SERVICE'||kind==='SERVICE'&&(serialized||available!==undefined)||kind==='GOODS'&&available===undefined||!serialized&&eligibleUnits.length||eligibleUnits.length>500||!distinct(eligibleUnits.map(u=>u.unitRef))||remaining>original||eligible>remaining||current!==undefined&&eligible!==(current<remaining?current:remaining)||kind==='SERVICE'&&eligible!==remaining||serialized&&(current!==BigInt(eligibleUnits.length)*1000000n||eligible!==current))return bad();
 return {sourceLineId,kind,serialized,originalBaseQty,remainingBaseQty,eligibleBaseQty,...(available!==undefined?{currentAvailableBaseQty:available}:{}),eligibleUnits,productName:label(x.productName),unitLabel:label(x.unitLabel,80),...(x.originalPayableMinor!==undefined?{originalPayableMinor:minor(x.originalPayableMinor)}:{})};
}
export function parsePurchaseReturnDetail(v:unknown,locationId:string,purchaseRef:string,cost:boolean):PurchaseReturnEligibleDetail{
 const x=record(v),lines=array(x.lines,line),units=lines.flatMap(l=>l.eligibleUnits.map(u=>u.unitRef)),id=uuid(x.purchaseRef),location=uuid(x.locationId);
 if(id!==purchaseRef||location!==locationId||!lines.length||lines.length>100||units.length>500||!distinct(units)||!distinct(lines.map(l=>l.sourceLineId))||(x.originalPayableMinor!==undefined)!==cost||(x.originalPaidMinor!==undefined)!==cost||lines.some(l=>(l.originalPayableMinor!==undefined)!==cost))return bad();
 const amounts=cost?{originalPayableMinor:minor(x.originalPayableMinor),originalPaidMinor:minor(x.originalPaidMinor)}:undefined;
 if(amounts&&(BigInt(amounts.originalPaidMinor)>BigInt(amounts.originalPayableMinor)||lines.reduce((n,l)=>n+BigInt(l.originalPayableMinor!),0n)!==BigInt(amounts.originalPayableMinor)))return bad();
 return {purchaseRef:id,locationId:location,invoiceDisplay:label(x.invoiceDisplay,120),invoiceDate:day(x.invoiceDate),supplierName:label(x.supplierName,120),lines,...amounts};
}
function selection(v:unknown):PurchaseReturnSelection{const x=record(v),unitRefs=array(x.unitRefs,uuid).sort();if(unitRefs.length>500||!distinct(unitRefs))return bad();return {sourceLineId:uuid(x.sourceLineId),baseQty:qty(x.baseQty,true),unitRefs};}
export function parsePurchaseReturnReview(v:unknown,input:PurchaseReturnReviewInput,invoiceDisplay:string):PurchaseReturnReviewResult{
 const x=record(v),selected=array(x.selection,selection),expected=input.lines.map(selection);
 if(x.status!=='CONFIG_REQUIRED'||x.invoiceDisplay!==invoiceDisplay||JSON.stringify(selected)!==JSON.stringify(expected))return bad();
 return {status:'CONFIG_REQUIRED',invoiceDisplay,message:label(x.message),selection:selected};
}
export const purchaseReturnApi={
 async candidates(locationId:string,invoiceSearch:string,cost:boolean){return parsePurchaseReturnCandidates(await read('/purchase-returns/eligible'+params({locationId,invoiceSearch})),cost);},
 async detail(locationId:string,purchaseRef:string,cost:boolean){return parsePurchaseReturnDetail(await read('/purchase-returns/eligible/'+segment(purchaseRef)+params({locationId})),locationId,purchaseRef,cost);},
 async review(input:PurchaseReturnReviewInput,invoiceDisplay:string,csrf:string){return parsePurchaseReturnReview(await write('/purchase-returns/quote','POST',input,csrf),input,invoiceDisplay);}
};
