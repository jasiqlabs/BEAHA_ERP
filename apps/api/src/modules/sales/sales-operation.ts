import type {AuthorizedIdentity,Tx} from '../identity/public.ts';
import {assertSamePayload,denied,id,requireActions,stale} from '../identity/public.ts';
import {resolveScope} from '../locations/public.ts';
import {saleDeliveryOutcome} from '../delivery/public.ts';
import {saleMinor,parseSaleQuote} from './sales-quote-input.ts';
import type {SaleQuoteInput} from './sales-quote-input.ts';
import {SALE_COMPLETE as ACTION,saleOperationDigest} from './sales-operation-digest.ts';
import type {SaleOperationSource} from './sales-operation-source.ts';
type Operation={branch_id:string;sale_id:string;digest:Buffer;actor_id?:string;action_key?:string;request_key?:string};
type Document={id:string;invoice_display:string;completed_at:Date;payable_minor:string;paid_minor:string;expected_finance_minor?:string;finance_receipt_display?:string|null;branch_id?:string;completed_by?:string;assembly_state?:string};
async function prior(tx:Tx,a:AuthorizedIdentity,key:string){
 return tx<Operation>('sales_operation').where({actor_id:a.user.id,action_key:ACTION,request_key:key}).first('branch_id','sale_id','digest');
}
async function outcome(tx:Tx,a:AuthorizedIdentity,op:Operation){
 const scope=await resolveScope(a,ACTION,op.branch_id,'HISTORICAL_READ',tx);
 if(scope.type!=='BRANCH')throw denied();
 const h=await tx<Document>('sales_document').where({id:op.sale_id,branch_id:op.branch_id,completed_by:a.user.id,assembly_state:'COMPLETED'}).first('id','invoice_display','completed_at','payable_minor','paid_minor','expected_finance_minor','finance_receipt_display');
 if(!h)throw stale();
 const rows=await tx('sales_allocation').where({sale_id:h.id}).orderBy('ordinal').select('receipt_display','amount_minor') as {receipt_display:string;amount_minor:string}[];
 const paid=BigInt(saleMinor(String(h.paid_minor),'payments')),payable=BigInt(saleMinor(String(h.payable_minor),'payableMinor'));
 if(paid>payable||rows.length>20||rows.reduce((n,r)=>n+BigInt(saleMinor(String(r.amount_minor),'payments',true)),0n)!==paid)throw stale();
 const expected=BigInt(saleMinor(String(h.expected_finance_minor??'0'),'finance'));
 if(expected>0n){requireActions(a,'finance.do.lookup','sales.pos.payment_record');const financeScope=await resolveScope(a,'finance.do.lookup',op.branch_id,'HISTORICAL_READ',tx);if(financeScope.type!=='BRANCH')throw denied();if(expected+paid>payable||typeof h.finance_receipt_display!=='string'||!h.finance_receipt_display.trim()||rows.some(r=>r.receipt_display===h.finance_receipt_display))throw stale();}
 const deliveryOutcome=await saleDeliveryOutcome(tx,a,op.branch_id,h.id);
 return {state:'CONFIRMED' as const,saleRef:h.id,invoiceDisplay:h.invoice_display,completedAt:new Date(h.completed_at).toISOString(),payableMinor:String(payable),paidMinor:String(paid),outstandingMinor:String(payable-paid),receiptDisplays:rows.map(r=>r.receipt_display),...(expected>0n?{expectedFinanceMinor:String(expected),customerOutstandingMinor:String(payable-paid-expected),financeReceiptDisplay:h.finance_receipt_display!}:{}),...(deliveryOutcome?{deliveryOutcome}:{}),allowedActions:['sales.invoice.view','sales.invoice.print','sales.receipt.view','sales.receipt.print'].filter(k=>a.actions.includes(k))};
}
/** Original committed outcome only. Unknown is not a failed sale or permission to
 * create another logical bill. No historical data before current scope check. */
export async function saleOperationStatus(tx:Tx,a:AuthorizedIdentity,requestValue:unknown){
 requireActions(a,ACTION);
 const key=id(requestValue,'requestKey'),op=await prior(tx,a,key);
 if(!op)return {state:'UNKNOWN' as const};
 return outcome(tx,a,op);
}
/** Call under identity guard after current location check and BEFORE any customer,
 * product, coupon, wallet or stock locks. Serializes the same logical request.
 * Replays bypass expiry/current pricing only after exact input and current scope
 * authorization; new attempts still need a valid fresh reviewed fingerprint. */
export async function lockSaleOperation(tx:Tx,a:AuthorizedIdentity,input:SaleQuoteInput,requestValue:unknown,operationKey:Buffer,source?:SaleOperationSource){
 requireActions(a,'sales.pos.view','sales.pos.quote',ACTION);
 if(source?.kind==='FINANCE_DO')requireActions(a,'finance.do.lookup','sales.pos.payment_record');
 if(source?.kind==='ESTIMATE')requireActions(a,'estimates.view','estimates.convert');
 const x=parseSaleQuote(input),key=id(requestValue,'requestKey');
 const scope=await resolveScope(a,ACTION,x.branchId,'HISTORICAL_READ',tx);if(scope.type!=='BRANCH')throw denied();
 const digest=saleOperationDigest(operationKey,x,key,source);
 await tx.raw('SELECT pg_advisory_xact_lock(hashtextextended(?,0))',['sales|'+a.user.id+'|'+ACTION+'|'+key]);
 const op=await prior(tx,a,key);
 if(op){
  if(op.branch_id!==x.branchId)throw denied();
  assertSamePayload(op.digest,digest);
  return {kind:'REPLAY' as const,result:await outcome(tx,a,op)};
 }
 const active=await resolveScope(a,ACTION,x.branchId,'ACTIVE_WRITE',tx);if(active.type!=='BRANCH')throw denied();
 return {kind:'NEW' as const,digest};
}
