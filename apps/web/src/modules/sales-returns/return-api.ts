import {safeDisplayMessage} from '../../shared/api.ts';
import {matchesReturnReceipt} from './return-receipt.ts';
import type {ReturnReceiptExpectation} from './return-receipt.ts';
import type {ReturnInvoiceCandidates,ReturnInvoiceCandidate,ReturnEligibleDetail,ReturnEligibleLine,ReturnEligibleUnit,ReturnReviewInput,ReturnReviewResult,ReturnSelection,ReturnFinancialAllocation,ReturnCompleteInput,ReturnConfirmed,ReturnOperationResult,ReturnHistorySummary,ReturnHistoryPage,ReturnHistoryDetail,ReturnHistoryLine,ReturnHistorySettlement} from '@beaha/contracts';
import {array,bad,boolean,params,read,record,segment,string,write} from '../identity/admin-api.ts';
import {RequestFault} from '../../shared/api.ts';
function uuid(v:unknown){const s=string(v);if(!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(s))return bad();return s.toLowerCase();}
function label(v:unknown,max=500){const s=string(v);if(!s.trim()||[...s].length>max||/[\u0000-\u001f\u007f]/u.test(s))return bad();return s;}
function minor(v:unknown){const s=string(v);if(!/^(0|[1-9][0-9]{0,18})$/.test(s)||BigInt(s)>9223372036854775807n)return bad();return s;}
function signedMinor(v:unknown){const s=string(v);if(!/^(0|-?[1-9][0-9]{0,18})$/.test(s)||BigInt(s)>9223372036854775807n||BigInt(s)<-9223372036854775807n)return bad();return s;}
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
 if(x.invoiceDisplay!==invoiceDisplay||JSON.stringify(selected)!==JSON.stringify(expected))return bad();
 if(x.status==='CONFIG_REQUIRED')return {status:x.status,invoiceDisplay,message:safeDisplayMessage(label(x.message),'Review the return with your administrator.'),selection:selected};
 if(x.status!=='REVIEWED')return bad();
 const returnMinor=minor(x.returnMinor),documentRoundingMinor=x.documentRoundingMinor===undefined?'0':signedMinor(x.documentRoundingMinor),maximumSettlementMinor=minor(x.maximumSettlementMinor),fingerprint=string(x.fingerprint),expiresAt=string(x.expiresAt),token=/^v1\.([1-9][0-9]{0,15})\.([0-9a-f]{64})$/.exec(fingerprint);
 if(!token||!Number.isSafeInteger(Number(token[1]))||!Number.isFinite(Date.parse(expiresAt))||Date.parse(expiresAt)!==Number(token[1])||BigInt(maximumSettlementMinor)>BigInt(returnMinor))return bad();
 const requested=new Map<string,bigint>();for(const l of expected)requested.set(l.sourceLineId,(requested.get(l.sourceLineId)??0n)+scaledQuantity(l.baseQty)!);
 const allocations=array(x.allocations,(v):ReturnFinancialAllocation=>{const y=record(v),sourceLineId=uuid(y.sourceLineId),m=record(y.amounts),baseQty=qty(m.baseQty,true),grossMinor=minor(m.grossMinor),discountMinor=minor(m.discountMinor),preTaxDiscountMinor=minor(m.preTaxDiscountMinor),postTaxDiscountMinor=minor(m.postTaxDiscountMinor),taxableMinor=minor(m.taxableMinor),cgstMinor=minor(m.cgstMinor),sgstMinor=minor(m.sgstMinor),igstMinor=minor(m.igstMinor),linePayableMinor=minor(m.linePayableMinor);
  if(!requested.has(sourceLineId)||scaledQuantity(baseQty)!==requested.get(sourceLineId)||BigInt(preTaxDiscountMinor)+BigInt(postTaxDiscountMinor)!==BigInt(discountMinor)||BigInt(taxableMinor)+BigInt(cgstMinor)+BigInt(sgstMinor)+BigInt(igstMinor)-BigInt(postTaxDiscountMinor)!==BigInt(linePayableMinor)||BigInt(discountMinor)>BigInt(grossMinor)||BigInt(igstMinor)>0n&&(BigInt(cgstMinor)>0n||BigInt(sgstMinor)>0n))return bad();
  return {sourceLineId,amounts:{baseQty,grossMinor,discountMinor,preTaxDiscountMinor,postTaxDiscountMinor,taxableMinor,cgstMinor,sgstMinor,igstMinor,linePayableMinor}};
 });
 if(allocations.length!==requested.size||!distinct(allocations.map(a=>a.sourceLineId))||allocations.reduce((sum,a)=>sum+BigInt(a.amounts.linePayableMinor),0n)+BigInt(documentRoundingMinor)!==BigInt(returnMinor))return bad();
 return {status:x.status,invoiceDisplay,message:safeDisplayMessage(label(x.message),'Review the return with your administrator.'),selection:selected,returnMinor,...(documentRoundingMinor==='0'?{}:{documentRoundingMinor}),maximumSettlementMinor,allocations,fingerprint,expiresAt};
}
export function parseReturnOperation(v:unknown):ReturnOperationResult{
 const x=record(v);if(x.state==='UNKNOWN')return {state:'UNKNOWN'};if(x.state!=='CONFIRMED')return bad();
 const returnNumber=minor(x.returnNumber),totalMinor=minor(x.totalMinor),refundMinor=minor(x.refundMinor),creditMinor=minor(x.creditMinor),completedAt=string(x.completedAt);
 if(returnNumber==='0'||!Number.isFinite(Date.parse(completedAt))||BigInt(refundMinor)+BigInt(creditMinor)>BigInt(totalMinor))return bad();
 return {state:'CONFIRMED',returnRef:uuid(x.returnRef),returnNumber,originalInvoiceDisplay:label(x.originalInvoiceDisplay,120),completedAt,totalMinor,refundMinor,creditMinor};
}
function confirmed(v:unknown):ReturnConfirmed{const x=parseReturnOperation(v);if(x.state!=='CONFIRMED')return bad();return x;}
export const returnApi={
 async candidates(branchId:string,invoiceSearch:string){return parseReturnCandidates(await read('/sales-returns/eligible'+params({branchId,invoiceSearch})));},
 async detail(branchId:string,saleRef:string){return parseReturnDetail(await read('/sales-returns/eligible/'+segment(saleRef)+params({branchId})),branchId,saleRef);},
 async review(input:ReturnReviewInput,invoiceDisplay:string,csrf:string){return parseReturnReview(await write('/sales-returns/quote','POST',input,csrf),input,invoiceDisplay);},
 async complete(input:ReturnCompleteInput,csrf:string,expected:{invoiceDisplay:string;totalMinor:string}){
  const result=confirmed(await write('/sales-returns/complete','POST',input,csrf));
  if(!matchesReturnReceipt(result,{...expected,settlement:input.quoteInput.settlement}))return bad();
  return result;
 },
 async operation(key:string,expected:ReturnReceiptExpectation){
  const result=parseReturnOperation(await read('/sales-returns/operations/'+segment(key)+params({action:'sales_returns.complete'})));
  if(result.state==='UNKNOWN')throw new RequestFault(404,{code:'RETURN_NOT_CONFIRMED',message:'The return is not confirmed yet. Check again or retry the same request.'});
  if(!matchesReturnReceipt(result,expected))return bad();
  return result;
 }
};

function recordedReason(v:unknown):string{const s=string(v);if(!s.trim()||[...s.trim()].length>500||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\p{Surrogate}]/u.test(s))return bad();return s;}
function historySummary(v:unknown):ReturnHistorySummary{
 const x=record(v),returnNumber=minor(x.returnNumber),totalMinor=minor(x.totalMinor),refundMinor=minor(x.refundMinor),creditMinor=minor(x.creditMinor),completedAt=string(x.completedAt);
 if(returnNumber==='0'||!Number.isFinite(Date.parse(completedAt))||BigInt(refundMinor)+BigInt(creditMinor)>BigInt(totalMinor))return bad();
 return {returnRef:uuid(x.returnRef),returnNumber,branchName:label(x.branchName),businessDate:day(x.businessDate),completedAt,originalInvoiceDisplay:label(x.originalInvoiceDisplay,120),customerName:label(x.customerName),totalMinor,refundMinor,creditMinor,...(Object.hasOwn(x,'originalSaleRef')?{originalSaleRef:uuid(x.originalSaleRef)}:{})};
}
export function parseReturnHistory(v:unknown):ReturnHistoryPage{
 const x=record(v),items=array(x.items,historySummary),nextCursor=x.nextCursor===null?null:string(x.nextCursor);
 if(items.length>50||!distinct(items.map(i=>i.returnRef))||nextCursor!==null&&(!items.length||nextCursor.length>4096||!/^[A-Za-z0-9_-]+$/.test(nextCursor)))return bad();
 return {items,nextCursor};
}
export function parseReturnHistoryDetail(v:unknown,expected:string):ReturnHistoryDetail{
 const x=record(v),head=historySummary(x),originalPayableMinor=minor(x.originalPayableMinor),originalPaidMinor=minor(x.originalPaidMinor),documentRoundingMinor=signedMinor(x.documentRoundingMinor);
 if(head.returnRef!==expected||BigInt(originalPaidMinor)>BigInt(originalPayableMinor))return bad();
 const lines=array(x.lines,(v):ReturnHistoryLine=>{const y=record(v),m=record(y.amounts),originalBaseQty=qty(y.originalBaseQty,true),baseQty=qty(m.baseQty,true),serialized=boolean(y.serialized),c=condition(y.condition),ordinal=y.ordinal;
 const amounts={baseQty,grossMinor:minor(m.grossMinor),discountMinor:minor(m.discountMinor),preTaxDiscountMinor:minor(m.preTaxDiscountMinor),postTaxDiscountMinor:minor(m.postTaxDiscountMinor),taxableMinor:minor(m.taxableMinor),cgstMinor:minor(m.cgstMinor),sgstMinor:minor(m.sgstMinor),igstMinor:minor(m.igstMinor),linePayableMinor:minor(m.linePayableMinor)};
 if(typeof ordinal!=='number'||!Number.isSafeInteger(ordinal)||ordinal<1||ordinal>500||scaledQuantity(baseQty)!>scaledQuantity(originalBaseQty)!||serialized&&(baseQty!=='1'||c==='NOT_APPLICABLE')||BigInt(amounts.preTaxDiscountMinor)+BigInt(amounts.postTaxDiscountMinor)!==BigInt(amounts.discountMinor)||BigInt(amounts.taxableMinor)+BigInt(amounts.cgstMinor)+BigInt(amounts.sgstMinor)+BigInt(amounts.igstMinor)-BigInt(amounts.postTaxDiscountMinor)!==BigInt(amounts.linePayableMinor))return bad();
 return {ordinal,productName:label(y.productName),unitLabel:label(y.unitLabel,80),originalBaseQty,serialized,condition:c,amounts};});
 const settlements=array(x.settlements,(v):ReturnHistorySettlement=>{const y=record(v),ordinal=y.ordinal,kind=y.kind,amountMinor=minor(y.amountMinor);if(typeof ordinal!=='number'||!Number.isSafeInteger(ordinal)||ordinal<1||ordinal>20||kind!=='RECORDED_REFUND'&&kind!=='INTERNAL_STORE_CREDIT'||amountMinor==='0'||kind==='INTERNAL_STORE_CREDIT'&&(Object.hasOwn(y,'modeLabel')||Object.hasOwn(y,'reference')))return bad();return {ordinal,kind,amountMinor,...(Object.hasOwn(y,'modeLabel')?{modeLabel:label(y.modeLabel,120)}:{}),...(Object.hasOwn(y,'reference')?{reference:label(y.reference,160)}:{})};});
 if(!lines.length||lines.length>500||settlements.length>20||lines.some((l,i)=>l.ordinal!==i+1)||settlements.some((l,i)=>l.ordinal!==i+1)||settlements.filter(s=>s.kind==='INTERNAL_STORE_CREDIT').length>1||lines.reduce((n,l)=>n+BigInt(l.amounts.linePayableMinor),0n)+BigInt(documentRoundingMinor)!==BigInt(head.totalMinor)||settlements.filter(s=>s.kind==='RECORDED_REFUND').reduce((n,s)=>n+BigInt(s.amountMinor),0n)!==BigInt(head.refundMinor)||settlements.filter(s=>s.kind==='INTERNAL_STORE_CREDIT').reduce((n,s)=>n+BigInt(s.amountMinor),0n)!==BigInt(head.creditMinor))return bad();
 return {...head,reason:recordedReason(x.reason),originalBusinessDate:day(x.originalBusinessDate),originalPayableMinor,originalPaidMinor,originalRoundingMinor:signedMinor(x.originalRoundingMinor),documentRoundingMinor,lines,settlements};
}
export const returnHistoryApi={
 list(q:{branchIds?:string;from?:string;to?:string;numberSearch?:string;customerId?:string;cursor?:string}){return read('/sales-returns'+params({...q,limit:25})).then(parseReturnHistory);},
 detail(ref:string){return read('/sales-returns/'+segment(ref)).then(v=>parseReturnHistoryDetail(v,ref));}
};
