import type {AuthorizedIdentity,Tx} from '../identity/public.ts';
import {absent,requireActions} from '../identity/public.ts';
import {resolveScope} from '../locations/public.ts';
import {renderSalePdf} from './sales-print.ts';
import {saleMinor} from './sales-quote-input.ts';
type Purpose='AUTO'|'RETRY'|'HISTORY';
/** BE14 receiving purpose: server-owned committed finance invoice access.
 * Auto submission is restricted to the original authorized completion actor.
 * History/retry require separate current grants and the recorded branch. */
export async function financeSaleAccess(tx:Tx,a:AuthorizedIdentity,saleId:string,purpose:Purpose){
 if(!['AUTO','RETRY','HISTORY'].includes(purpose))throw absent();
 const action=purpose==='AUTO'?'sales.pos.complete':purpose==='RETRY'?'sales.invoice.print':'sales.invoice.view';
 requireActions(a,action,purpose==='AUTO'?'finance.do.lookup':'finance.history.view',...(purpose==='RETRY'?['finance.invoice.email.retry']:[]));
 const h=await tx('sales_document').where({id:saleId,assembly_state:'COMPLETED'}).first('branch_id','completed_by','payable_minor','paid_minor','expected_finance_minor');
 if(!h||purpose==='AUTO'&&h.completed_by!==a.user.id)throw absent();
 const scope=await resolveScope(a,action,h.branch_id,'HISTORICAL_READ',tx);if(scope.type!=='BRANCH'||scope.id!==h.branch_id)throw absent();
 const expected=BigInt(saleMinor(String(h.expected_finance_minor),'finance')),payable=BigInt(saleMinor(String(h.payable_minor),'payableMinor')),paid=BigInt(saleMinor(String(h.paid_minor),'paidMinor'));
 if(expected<=0n||paid+expected>payable)throw absent();
 return {expectedFinanceMinor:String(expected),paidMinor:String(paid),remainingCustomerMinor:String(payable-paid-expected)};
}
export async function financeInvoiceSnapshot(tx:Tx,a:AuthorizedIdentity,saleId:string,purpose:'AUTO'|'RETRY'){
 await financeSaleAccess(tx,a,saleId,purpose);
 const h=await tx('sales_document as s').where({'s.id':saleId,'s.assembly_state':'COMPLETED'}).select('s.*',tx.raw("to_char(s.business_date,'YYYY-MM-DD') AS business_date")).first();if(!h)throw absent();
 const allocations=await tx('sales_allocation').where({sale_id:saleId}).orderBy('ordinal').limit(21);
 const lines=await tx('sales_line').where({sale_id:saleId}).orderBy('ordinal').limit(101);
 return {h,lines,allocations};
}
/** Only the server-owned caller receives the actual immutable PDF; no public
 * alternative document endpoint or finance-owned rendering engine. */
export function renderFinanceInvoice(snapshot:Awaited<ReturnType<typeof financeInvoiceSnapshot>>){return renderSalePdf(snapshot.h,snapshot.lines,snapshot.allocations);}
