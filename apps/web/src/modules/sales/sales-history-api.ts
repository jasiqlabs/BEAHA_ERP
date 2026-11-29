import type {SaleSummary,SaleHistoryPage,SaleInvoiceDetail,SaleInvoiceLine,SaleReceipts,SaleReceipt} from '@beaha/contracts';
import {RequestFault} from '../../shared/api.ts';
import {read,params,segment} from '../identity/admin-api.ts';
import {PosResponseError,saleAmounts,saleActions} from './pos-response.ts';
const fail=():never=>{throw new PosResponseError();};
function object(v:unknown,keys:readonly string[]){if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).length!==keys.length||Object.keys(v).some(k=>!keys.includes(k)))return fail();return v as Record<string,unknown>;}
function text(v:unknown,max=500){if(typeof v!=='string'||!v.trim()||v.length>max)return fail();return v;}
function ref(v:unknown){const s=text(v,36);if(!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(s))return fail();return s;}
function day(v:unknown){const s=text(v,10),d=new Date(s+'T00:00:00Z');if(!/^\d{4}-\d{2}-\d{2}$/.test(s)||!Number.isFinite(+d)||d.toISOString().slice(0,10)!==s)return fail();return s;}
function time(v:unknown){const s=text(v,40);if(!Number.isFinite(Date.parse(s)))return fail();return s;}
function money(v:unknown){if(typeof v!=='string'||!/^(0|[1-9][0-9]{0,18})$/.test(v)||BigInt(v)>9223372036854775807n)return fail();return v;}
function quantity(v:unknown){if(typeof v!=='string'||!/^(0|[1-9][0-9]{0,11})(?:\.[0-9]{1,6})?$/.test(v)||/^0(?:\.0+)?$/.test(v))return fail();return v;}
function ordinal(v:unknown,max:number){if(typeof v!=='number'||!Number.isSafeInteger(v)||v<1||v>max)return fail();return v;}
const headerKeys=['id','branchName','invoiceDisplay','businessDate','completedAt','customerName','classification','payableMinor','paidMinor','outstandingMinor','allowedActions'];
function header(x:Record<string,unknown>):SaleSummary{if(x.classification!=='GST'&&x.classification!=='LAWFUL_NON_GST')return fail();return {id:ref(x.id),branchName:text(x.branchName),invoiceDisplay:text(x.invoiceDisplay,160),businessDate:day(x.businessDate),completedAt:time(x.completedAt),customerName:text(x.customerName),classification:x.classification,...saleAmounts(x),allowedActions:saleActions(x.allowedActions)};}
export function parseSaleHistory(v:unknown):SaleHistoryPage{const x=object(v,['items','nextCursor']);if(!Array.isArray(x.items)||x.items.length>50)return fail();const items=x.items.map(v=>header(object(v,headerKeys))),nextCursor=x.nextCursor===null?null:text(x.nextCursor,4096);if(new Set(items.map(v=>v.id)).size!==items.length||nextCursor&&(!items.length||!/^[A-Za-z0-9_-]+$/.test(nextCursor)))return fail();return {items,nextCursor};}
export function parseSaleInvoice(v:unknown,id:string):SaleInvoiceDetail{const x=object(v,[...headerKeys,'grossMinor','discountMinor','taxMinor','roundingMinor','lines']),h=header(x);if(h.id!==id||!Array.isArray(x.lines)||!x.lines.length||x.lines.length>100)return fail();
 const lines:SaleInvoiceLine[]=x.lines.map((v,i)=>{const l=object(v,['ordinal','productLabel','unitLabel','qty','baseQty','unitPriceMinor','grossMinor','itemDiscountMinor','billDiscountMinor','taxableMinor','cgstMinor','sgstMinor','igstMinor','lineTotalMinor']);if(ordinal(l.ordinal,100)!==i+1)return fail();return {ordinal:i+1,productLabel:text(l.productLabel),unitLabel:text(l.unitLabel),qty:quantity(l.qty),baseQty:quantity(l.baseQty),unitPriceMinor:money(l.unitPriceMinor),grossMinor:money(l.grossMinor),itemDiscountMinor:money(l.itemDiscountMinor),billDiscountMinor:money(l.billDiscountMinor),taxableMinor:money(l.taxableMinor),cgstMinor:money(l.cgstMinor),sgstMinor:money(l.sgstMinor),igstMinor:money(l.igstMinor),lineTotalMinor:money(l.lineTotalMinor)};});
 const grossMinor=money(x.grossMinor),discountMinor=money(x.discountMinor),taxMinor=money(x.taxMinor),roundingMinor=text(x.roundingMinor,4);
 if(!/^-?(0|[1-9][0-9]?)$/.test(roundingMinor)||BigInt(roundingMinor)<-50n||BigInt(roundingMinor)>50n||lines.reduce((n,l)=>n+BigInt(l.grossMinor),0n)!==BigInt(grossMinor)||lines.reduce((n,l)=>n+BigInt(l.itemDiscountMinor)+BigInt(l.billDiscountMinor),0n)!==BigInt(discountMinor)||lines.reduce((n,l)=>n+BigInt(l.cgstMinor)+BigInt(l.sgstMinor)+BigInt(l.igstMinor),0n)!==BigInt(taxMinor)||lines.reduce((n,l)=>n+BigInt(l.lineTotalMinor),0n)+BigInt(roundingMinor)!==BigInt(h.payableMinor))return fail();
 return {...h,grossMinor,discountMinor,taxMinor,roundingMinor,lines};}
export function parseSaleReceipts(v:unknown,id:string):SaleReceipts{const x=object(v,['sale','items']),sale=header(object(x.sale,headerKeys));if(sale.id!==id||!Array.isArray(x.items)||x.items.length>20)return fail();const items:SaleReceipt[]=x.items.map((v,i)=>{const l=object(v,['id','ordinal','mode','amountMinor','receiptDisplay','recordedAt']);if(l.mode!=='CASH'&&l.mode!=='CARD'&&l.mode!=='UPI'&&l.mode!=='WALLET'||ordinal(l.ordinal,20)!==i+1)return fail();const amountMinor=money(l.amountMinor);if(amountMinor==='0')return fail();return {id:ref(l.id),ordinal:i+1,mode:l.mode,amountMinor,receiptDisplay:text(l.receiptDisplay,160),recordedAt:time(l.recordedAt)};});if(new Set(items.map(i=>i.id)).size!==items.length||new Set(items.map(i=>i.receiptDisplay)).size!==items.length||items.reduce((n,i)=>n+BigInt(i.amountMinor),0n)!==BigInt(sale.paidMinor))return fail();return {sale,items};}
export async function downloadSaleDocument(id:string,receiptId?:string){
 const path='/api/v1/sales/'+segment(id)+(receiptId===undefined?'/invoice.pdf':'/receipts/'+segment(receiptId)+'.pdf');
 let response:Response;try{response=await fetch(path,{credentials:'same-origin',cache:'no-store',redirect:'error',headers:{Accept:'application/pdf'},signal:AbortSignal.timeout(60000)});}catch{throw new RequestFault(0,{code:'NETWORK',message:'The document could not be downloaded. Try again.'});}
 if(!response.ok)throw new RequestFault(response.status,{code:'DOCUMENT_UNAVAILABLE',message:response.status===409?'The recorded document does not have a supported verified print format. Contact your administrator.':'The recorded document is unavailable. Try again.'});
 if(response.headers.get('Content-Type')!=='application/pdf'||!response.body)return fail();
 const max=32*1024*1024,reader=response.body.getReader(),chunks:ArrayBuffer[]=[];let n=0;
 try{for(;;){const part=await reader.read();if(part.done)break;n+=part.value.byteLength;if(n>max){await reader.cancel();return fail();}chunks.push(Uint8Array.from(part.value).buffer);}}finally{reader.releaseLock();}
 const blob=new Blob(chunks,{type:'application/pdf'});if(n<8||await blob.slice(0,5).text()!=='%PDF-')return fail();
 const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=receiptId===undefined?'invoice.pdf':'receipt.pdf';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
export const salesHistoryApi={
 list(q:{branchIds?:string;from?:string;to?:string;invoiceSearch?:string;customerId?:string;cursor?:string}){return read('/sales'+params({...q,limit:25})).then(parseSaleHistory);},
 invoice(id:string){return read('/sales/'+segment(id)).then(v=>parseSaleInvoice(v,id));},
 receipts(id:string){return read('/sales/'+segment(id)+'/receipts').then(v=>parseSaleReceipts(v,id));}
};
