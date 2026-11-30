import type {ReturnInvoiceCandidates,ReturnInvoiceCandidate,ReturnEligibleDetail,ReturnEligibleLine,ReturnEligibleUnit,ReturnReviewInput,ReturnReviewResult,ReturnSelection} from '@beaha/contracts';
import {array,bad,boolean,params,read,record,segment,string,write} from '../identity/admin-api.ts';
function uuid(v:unknown){const s=string(v);if(!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(s))return bad();return s.toLowerCase();}
function label(v:unknown,max=500){const s=string(v);if(!s.trim()||[...s].length>max||/[\u0000-\u001f\u007f]/u.test(s))return bad();return s;}
function minor(v:unknown){const s=string(v);if(!/^(0|[1-9][0-9]{0,18})$/.test(s)||BigInt(s)>9223372036854775807n)return bad();return s;}
function day(v:unknown){const s=string(v);if(!/^\d{4}-\d{2}-\d{2}$/.test(s)||s.startsWith('0000-'))return bad();const d=new Date(s+'T00:00:00Z');if(!Number.isFinite(+d)||d.toISOString().slice(0,10)!==s)return bad();return s;}
export function scaledQuantity(v:unknown):bigint|null{
 if(typeof v!=='string'||!/^(0|[1-9][0-9]{0,11})(?:\.[0-9]{1,6})?$/.test(v))return null;
 const [w='0',f='']=v.split('.');return BigInt(w)*1000000n+BigInt(f.padEnd(6,'0'));
}
export function quantityText(v:bigint){const f=String(v%1000000n).padStart(6,'0').replace(/0+$/,'');return String(v/1000000n)+(f?'.'+f:'');}
function qty(v:unknown,positive=false){const n=scaledQuantity(v);if(n===null||positive&&n===0n)return bad();return quantityText(n);}
function condition(v:unknown):ReturnSelection['condition']{if(v!=='RESALABLE'&&v!=='NON_RESALABLE'&&v!=='NOT_APPLICABLE')return bad();return v;}
function distinct(values:string[]){return new Set(values).size===values.length;}
function candidate(v:unknown):ReturnInvoiceCandidate{const x=record(v);return {saleRef:uuid(x.saleRef),invoiceDisplay:label(x.invoiceDisplay,120),businessDate:day(x.businessDate),customerName:label(x.customerName),payableMinor:minor(x.payableMinor)};}
export function parseReturnCandidates(v:unknown):ReturnInvoiceCandidates{const x=record(v),items=array(x.items,candidate);if(items.length>50||!distinct(items.map(i=>i.saleRef)))return bad();return {items};}
function unit(v:unknown):ReturnEligibleUnit{const x=record(v),imeis=array(x.imeis,v=>label(v,32));if(imeis.length>2||!distinct(imeis))return bad();return {unitRef:uuid(x.unitRef),skuId:uuid(x.skuId),sourceLineId:uuid(x.sourceLineId),serialDisplay:label(x.serialDisplay,160),imeis};}
function line(v:unknown):ReturnEligibleLine{
 const x=record(v),sourceLineId=uuid(x.sourceLineId),kind=x.kind,serialized=boolean(x.serialized),originalBaseQty=qty(x.originalBaseQty,true),remainingBaseQty=qty(x.remainingBaseQty),eligibleUnits=array(x.eligibleUnits,unit);
 if(kind!=='GOODS'&&kind!=='SERVICE'||kind==='SERVICE'&&serialized||!serialized&&eligibleUnits.length||eligibleUnits.length>500||eligibleUnits.some(u=>u.sourceLineId!==sourceLineId)||!distinct(eligibleUnits.map(u=>u.unitRef))||scaledQuantity(remainingBaseQty)!>scaledQuantity(originalBaseQty)!||BigInt(eligibleUnits.length)*1000000n>scaledQuantity(remainingBaseQty)!)return bad();
 return {sourceLineId,kind,serialized,originalBaseQty,remainingBaseQty,eligibleUnits,productName:label(x.productName),unitLabel:label(x.unitLabel,80)};
}
export function parseReturnDetail(v:unknown,branchId:string,saleRef:string):ReturnEligibleDetail{
 const x=record(v),lines=array(x.lines,line),units=lines.flatMap(l=>l.eligibleUnits.map(u=>u.unitRef)),id=uuid(x.saleRef),branch=uuid(x.branchId),originalPayableMinor=minor(x.originalPayableMinor),originalPaidMinor=minor(x.originalPaidMinor);
 if(id!==saleRef||branch!==branchId||!lines.length||lines.length>100||units.length>500||!distinct(units)||!distinct(lines.map(l=>l.sourceLineId))||BigInt(originalPaidMinor)>BigInt(originalPayableMinor))return bad();
 return {saleRef:id,branchId:branch,invoiceDisplay:label(x.invoiceDisplay,120),businessDate:day(x.businessDate),customerName:label(x.customerName),originalPayableMinor,originalPaidMinor,financeLinked:boolean(x.financeLinked),lines};
}
function selection(v:unknown):ReturnSelection{const x=record(v),unitRefs=array(x.unitRefs,uuid).sort();if(unitRefs.length>500||!distinct(unitRefs))return bad();return {sourceLineId:uuid(x.sourceLineId),baseQty:qty(x.baseQty,true),unitRefs,condition:condition(x.condition)};}
export function parseReturnReview(v:unknown,input:ReturnReviewInput,invoiceDisplay:string):ReturnReviewResult{
 const x=record(v),selected=array(x.selection,selection),expected=input.lines.map(selection);
 if(x.status!=='CONFIG_REQUIRED'||x.invoiceDisplay!==invoiceDisplay||JSON.stringify(selected)!==JSON.stringify(expected))return bad();
 return {status:x.status,invoiceDisplay,message:label(x.message),selection:selected};
}
export const returnApi={
 async candidates(branchId:string,invoiceSearch:string){return parseReturnCandidates(await read('/sales-returns/eligible'+params({branchId,invoiceSearch})));},
 async detail(branchId:string,saleRef:string){return parseReturnDetail(await read('/sales-returns/eligible/'+segment(saleRef)+params({branchId})),branchId,saleRef);},
 async review(input:ReturnReviewInput,invoiceDisplay:string,csrf:string){return parseReturnReview(await write('/sales-returns/quote','POST',input,csrf),input,invoiceDisplay);}
};
