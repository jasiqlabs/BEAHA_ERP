import type {AuthorizedIdentity,Tx} from '../identity/public.ts';
import {absent,denied,id,requireActions} from '../identity/public.ts';
import {resolveScope,saleReadBranches} from '../locations/public.ts';
import {ApiFault} from '../../platform/http-fault.ts';
import {reconcileSaleIssue} from './sales-settlement-policy.ts';
import type {SaleIssueAllocation,SaleIssueFacts} from './sales-settlement-policy.ts';

type Header={id:string;branch_id:string;customer_id:string;invoice_display:string;payable_minor:string;paid_minor:string;expected_finance_minor:string;customer_snapshot:Snapshot;registration_snapshot:Snapshot};
type Snapshot={name?:unknown;branchName?:unknown};
type Row={ordinal:number;mode:string;amount_minor:string;receipt_display:string};
export type SaleReturnPresence=(tx:Tx,originalSaleRef:string)=>Promise<boolean>;
const HISTORY='sales.history.view',INVOICE='sales.invoice.view',VIEW='sales.settlement.view',RECORD='sales.settlement.record';
function reviewRequired(){return new ApiFault(409,{code:'SETTLEMENT_REVIEW_REQUIRED',message:'This invoice payment history requires review before recording a payment.'});}
function label(value:unknown,max=120):string{if(typeof value!=='string'||value!==value.trim()||!value||[...value].length>max||/[\u0000-\u001f\u007f-\u009f\p{Surrogate}]/u.test(value))throw reviewRequired();return value;}
/** Private candidate, not registered as a route. Caller holds current identity
 * authorization and logical-request lock. Lock the same original header as BE16
 * before reading return and receipt facts. Do not modify the original invoice. */
export async function lockOriginalSettlementSale(tx:Tx,a:AuthorizedIdentity,saleValue:unknown,returnPresence?:SaleReturnPresence){
 requireActions(a,HISTORY,INVOICE,VIEW,RECORD);
 const saleRef=id(saleValue,'invoice');
 if(!returnPresence)throw reviewRequired();
 const allowedBranches=saleReadBranches(tx,a,HISTORY).clearSelect().select('l.id');
 const hint=await tx('sales_document').where({id:saleRef,assembly_state:'COMPLETED'}).whereIn('branch_id',allowedBranches).first('branch_id') as {branch_id:string}|undefined;
 if(!hint)throw absent();
 const scope=await resolveScope(a,RECORD,hint.branch_id,'ACTIVE_WRITE',tx);
 if(scope.type!=='BRANCH'||scope.id!==hint.branch_id)throw denied();
 const h=await tx('sales_document').where({id:saleRef,branch_id:scope.id,assembly_state:'COMPLETED'}).forUpdate().first('id','branch_id','customer_id','invoice_display','payable_minor','paid_minor','expected_finance_minor','customer_snapshot','registration_snapshot') as Header|undefined;
 if(!h)throw absent();
 // Never reinterpret a historical return or lender allocation as cash/debt offset.
 if(await returnPresence(tx,saleRef)!==false||h.expected_finance_minor!=='0')throw reviewRequired();
 const rows=await tx('sales_allocation').where({sale_id:saleRef}).orderBy('ordinal').limit(21).select('ordinal','mode','amount_minor','receipt_display') as Row[];
 const allocations:SaleIssueAllocation[]=rows.map(r=>({ordinal:r.ordinal,mode:r.mode,amountMinor:r.amount_minor,receiptDisplay:r.receipt_display}));
 const issue:SaleIssueFacts={payableMinor:h.payable_minor,paidMinor:h.paid_minor,expectedFinanceMinor:h.expected_finance_minor,allocations};
 const reconciled=reconcileSaleIssue(issue);
 return {saleRef,branchId:scope.id,customerId:h.customer_id,invoiceDisplay:label(h.invoice_display),partyName:label(h.customer_snapshot?.name),locationName:label(h.registration_snapshot?.branchName),issue,reconciled,hasCommittedReturn:false as const};
}
