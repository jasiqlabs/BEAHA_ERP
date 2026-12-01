import {safeDisplayMessage} from '../../shared/api.ts';
import type {PurchaseReturnInvoiceCandidate,PurchaseReturnInvoiceCandidates,PurchaseReturnEligibleUnit,PurchaseReturnEligibleLine,PurchaseReturnEligibleDetail,PurchaseReturnSelection,PurchaseReturnReviewInput,PurchaseReturnReviewResult,PurchaseReturnAllocation,PurchaseReturnCompleteInput,PurchaseReturnConfirmed,PurchaseReturnOperationResult,PurchaseReturnHistorySummary,PurchaseReturnHistoryPage,PurchaseReturnHistoryDetail,PurchaseReturnHistoryLine,PurchaseReturnHistorySettlement} from '@beaha/contracts';
import {array,bad,boolean,params,read,record,segment,string,write} from '../identity/admin-api.ts';
import {RequestFault} from '../../shared/api.ts';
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
 if(x.invoiceDisplay!==invoiceDisplay||JSON.stringify(selected)!==JSON.stringify(expected))return bad();
 if(x.status==='CONFIG_REQUIRED')return {status:x.status,invoiceDisplay,message:safeDisplayMessage(label(x.message),'Review the purchase return with your administrator.'),selection:selected};
 if(x.status!=='REVIEWED')return bad();
 const returnMinor=minor(x.returnMinor),maximumSettlementMinor=minor(x.maximumSettlementMinor),refundMinor=minor(x.refundMinor),creditMinor=minor(x.creditMinor),fingerprint=string(x.fingerprint),expiresAt=string(x.expiresAt),token=/^v1\.([1-9][0-9]{0,15})\.([0-9a-f]{64})$/.exec(fingerprint);
 const proposed=(kind:string)=>input.settlement.filter(e=>e.kind===kind).reduce((n,e)=>n+BigInt(minor(e.amountMinor)),0n);
 if(!token||!Number.isSafeInteger(Number(token[1]))||Date.parse(expiresAt)!==Number(token[1])||BigInt(maximumSettlementMinor)>BigInt(returnMinor)||BigInt(refundMinor)+BigInt(creditMinor)>BigInt(maximumSettlementMinor)||BigInt(refundMinor)!==proposed('SUPPLIER_REFUND')||BigInt(creditMinor)!==proposed('SUPPLIER_CREDIT'))return bad();
 const requested=new Map(expected.map(l=>[l.sourceLineId,l.baseQty]));
 const allocations=array(x.allocations,(v):PurchaseReturnAllocation=>{const a=record(v),sourceLineId=uuid(a.sourceLineId),m=record(a.amounts),baseQty=qty(m.baseQty,true),grossMinor=minor(m.grossMinor),discountMinor=minor(m.discountMinor),taxableMinor=minor(m.taxableMinor),taxMinor=minor(m.taxMinor),payableMinor=minor(m.payableMinor),components=array(m.components,v=>{const c=record(v);return {label:label(c.label,80),amountMinor:minor(c.amountMinor)};});
  if(requested.get(sourceLineId)!==baseQty||components.length>16||components.reduce((n,c)=>n+BigInt(c.amountMinor),0n)!==BigInt(taxMinor)||BigInt(taxableMinor)+BigInt(taxMinor)!==BigInt(payableMinor)||![BigInt(taxableMinor)+BigInt(discountMinor),BigInt(payableMinor)+BigInt(discountMinor)].includes(BigInt(grossMinor)))return bad();
  return {sourceLineId,amounts:{baseQty,grossMinor,discountMinor,taxableMinor,taxMinor,payableMinor,components}};
 });
 if(allocations.length!==requested.size||!distinct(allocations.map(a=>a.sourceLineId))||allocations.reduce((n,a)=>n+BigInt(a.amounts.payableMinor),0n)!==BigInt(returnMinor))return bad();
 return {status:x.status,invoiceDisplay,selection:selected,returnMinor,maximumSettlementMinor,refundMinor,creditMinor,allocations,message:safeDisplayMessage(label(x.message),'Review the purchase return with your administrator.'),fingerprint,expiresAt};
}
type ExpectedPurchaseReturn={invoiceDisplay:string;totalMinor:string;refundMinor:string;creditMinor:string};
export function parsePurchaseReturnOperation(v:unknown,expected?:ExpectedPurchaseReturn):PurchaseReturnOperationResult{
 const x=record(v);if(x.state==='UNKNOWN')return {state:'UNKNOWN'};if(x.state!=='CONFIRMED')return bad();
 const returnNumber=minor(x.returnNumber),totalMinor=minor(x.totalMinor),refundMinor=minor(x.refundMinor),creditMinor=minor(x.creditMinor),completedAt=string(x.completedAt);
 if(returnNumber==='0'||!Number.isFinite(Date.parse(completedAt))||BigInt(refundMinor)+BigInt(creditMinor)>BigInt(totalMinor))return bad();
 const result:PurchaseReturnConfirmed={state:'CONFIRMED',returnRef:uuid(x.returnRef),returnNumber,originalInvoiceDisplay:label(x.originalInvoiceDisplay,120),completedAt,totalMinor,refundMinor,creditMinor};
 if(expected&&(result.originalInvoiceDisplay!==expected.invoiceDisplay||result.totalMinor!==expected.totalMinor||result.refundMinor!==expected.refundMinor||result.creditMinor!==expected.creditMinor))return bad();
 return result;
}
function confirmed(v:unknown,expected:ExpectedPurchaseReturn):PurchaseReturnConfirmed{const x=parsePurchaseReturnOperation(v,expected);if(x.state!=='CONFIRMED')return bad();return x;}
export const purchaseReturnApi={
 async candidates(locationId:string,invoiceSearch:string,cost:boolean){return parsePurchaseReturnCandidates(await read('/purchase-returns/eligible'+params({locationId,invoiceSearch})),cost);},
 async detail(locationId:string,purchaseRef:string,cost:boolean){return parsePurchaseReturnDetail(await read('/purchase-returns/eligible/'+segment(purchaseRef)+params({locationId})),locationId,purchaseRef,cost);},
 async review(input:PurchaseReturnReviewInput,invoiceDisplay:string,csrf:string){return parsePurchaseReturnReview(await write('/purchase-returns/quote','POST',input,csrf),input,invoiceDisplay);},
 async complete(input:PurchaseReturnCompleteInput,csrf:string,expected:ExpectedPurchaseReturn){
  return confirmed(await write('/purchase-returns/complete','POST',input,csrf),expected);
 },
 async operation(key:string,expected:ExpectedPurchaseReturn){
  const result=parsePurchaseReturnOperation(await read('/purchase-returns/operations/'+segment(key)+params({action:'purchase_returns.complete'})),expected);
  if(result.state==='UNKNOWN')throw new RequestFault(404,{code:'RETURN_NOT_CONFIRMED',message:'The purchase return is not confirmed yet. Check again or retry the same request.'});
  return result;
 }
};

function historySummary(v:unknown,cost:boolean,sourceLink:boolean):PurchaseReturnHistorySummary{
 const x=record(v),locationType=x.locationType,returnNumber=minor(x.returnNumber),completedAt=string(x.completedAt);
 if(locationType!=='BRANCH'&&locationType!=='WAREHOUSE'||returnNumber==='0'||!Number.isFinite(Date.parse(completedAt))||['totalMinor','refundMinor','creditMinor'].some(k=>(x[k]!==undefined)!==cost)||(x.originalPurchaseRef!==undefined)!==sourceLink)return bad();
 const amounts=cost?{totalMinor:minor(x.totalMinor),refundMinor:minor(x.refundMinor),creditMinor:minor(x.creditMinor)}:undefined;
 if(amounts&&BigInt(amounts.refundMinor)+BigInt(amounts.creditMinor)>BigInt(amounts.totalMinor))return bad();
 return {returnRef:uuid(x.returnRef),returnNumber,locationName:label(x.locationName),locationType,businessDate:day(x.businessDate),completedAt,originalInvoiceDisplay:label(x.originalInvoiceDisplay,120),supplierName:label(x.supplierName,120),...amounts,...(sourceLink?{originalPurchaseRef:uuid(x.originalPurchaseRef)}:{})};
}
export function parsePurchaseReturnHistoryPage(v:unknown,cost:boolean,sourceLink:boolean):PurchaseReturnHistoryPage{
 const x=record(v),items=array(x.items,v=>historySummary(v,cost,sourceLink)),nextCursor=x.nextCursor===null?null:string(x.nextCursor);
 if(items.length>50||!distinct(items.map(i=>i.returnRef))||nextCursor&&(!items.length||nextCursor.length>4096||!/^[A-Za-z0-9_-]+$/.test(nextCursor))||nextCursor==='')return bad();
 return {items,nextCursor};
}
export function parsePurchaseReturnHistoryDetail(v:unknown,ref:string,cost:boolean,sourceLink:boolean):PurchaseReturnHistoryDetail{
 const x=record(v),head=historySummary(v,cost,sourceLink),reason=string(x.reason);
 if(head.returnRef!==ref||!reason.trim()||[...reason.trim()].length>500||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\p{Surrogate}]/u.test(reason)||['originalPayableMinor','originalPaidMinor','settlements'].some(k=>(x[k]!==undefined)!==cost))return bad();
 const lines=array(x.lines,(v):PurchaseReturnHistoryLine=>{const l=record(v),ordinal=l.ordinal,rawKind=l.kind,serialized=boolean(l.serialized),originalBaseQty=qty(l.originalBaseQty,true),baseQty=qty(l.baseQty,true);
  if(rawKind!=='GOODS'&&rawKind!=='SERVICE')return bad();
  const kind=rawKind;
  if(typeof ordinal!=='number'||!Number.isInteger(ordinal)||ordinal<1||ordinal>600||kind==='SERVICE'&&serialized||serialized&&baseQty!=='1'||scaledQuantity(baseQty)!>scaledQuantity(originalBaseQty)!||(l.amounts!==undefined)!==cost)return bad();
  const core:PurchaseReturnHistoryLine={ordinal,kind,serialized,productName:label(l.productName),unitLabel:label(l.unitLabel,80),baseQty,originalBaseQty};
  if(!cost)return core;
  const a=record(l.amounts),grossMinor=minor(a.grossMinor),discountMinor=minor(a.discountMinor),taxableMinor=minor(a.taxableMinor),taxMinor=minor(a.taxMinor),payableMinor=minor(a.payableMinor),components=array(a.components,v=>{const z=record(v);return {label:label(z.label,80),amountMinor:minor(z.amountMinor)};});
  if(components.length>16||components.reduce((n,z)=>n+BigInt(z.amountMinor),0n)!==BigInt(taxMinor)||BigInt(taxableMinor)+BigInt(taxMinor)!==BigInt(payableMinor)||![BigInt(taxableMinor)+BigInt(discountMinor),BigInt(payableMinor)+BigInt(discountMinor)].includes(BigInt(grossMinor)))return bad();
  return {...core,amounts:{grossMinor,discountMinor,taxableMinor,taxMinor,payableMinor,components}};
 });
 if(!lines.length||lines.length>600||lines.some((l,i)=>l.ordinal!==i+1))return bad();
 const core={...head,reason,originalInvoiceDate:day(x.originalInvoiceDate),lines};
 if(!cost)return core;
 const originalPayableMinor=minor(x.originalPayableMinor),originalPaidMinor=minor(x.originalPaidMinor);
 const settlements=array(x.settlements,(v):PurchaseReturnHistorySettlement=>{const z=record(v),ordinal=z.ordinal,kind=z.kind,amountMinor=minor(z.amountMinor);
  if(typeof ordinal!=='number'||!Number.isInteger(ordinal)||ordinal<1||ordinal>20||kind!=='SUPPLIER_REFUND'&&kind!=='SUPPLIER_CREDIT'||amountMinor==='0')return bad();
  return {ordinal,kind,amountMinor,...(z.modeLabel!==undefined?{modeLabel:label(z.modeLabel,120)}:{}),...(z.reference!==undefined?{reference:label(z.reference,160)}:{})};
 });
 if(settlements.length>20||settlements.some((s,i)=>s.ordinal!==i+1)||BigInt(originalPaidMinor)>BigInt(originalPayableMinor)||BigInt(head.totalMinor!)>BigInt(originalPayableMinor)||lines.reduce((n,l)=>n+BigInt(l.amounts!.payableMinor),0n)!==BigInt(head.totalMinor!)||settlements.filter(s=>s.kind==='SUPPLIER_REFUND').reduce((n,s)=>n+BigInt(s.amountMinor),0n)!==BigInt(head.refundMinor!)||settlements.filter(s=>s.kind==='SUPPLIER_CREDIT').reduce((n,s)=>n+BigInt(s.amountMinor),0n)!==BigInt(head.creditMinor!))return bad();
 return {...core,originalPayableMinor,originalPaidMinor,settlements};
}
export const purchaseReturnHistoryApi={
 async list(filters:{locationIds?:string;from?:string;to?:string;numberSearch?:string;cursor?:string;limit?:number},cost:boolean,sourceLink:boolean){return parsePurchaseReturnHistoryPage(await read('/purchase-returns'+params(filters)),cost,sourceLink);},
 async detail(ref:string,cost:boolean,sourceLink:boolean){return parsePurchaseReturnHistoryDetail(await read('/purchase-returns/'+segment(ref)+'/history/detail'),ref,cost,sourceLink);}
};
