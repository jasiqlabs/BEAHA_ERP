import type {AuthorizedIdentity,Tx} from '../identity/public.ts';
import {absent,denied,id,requireActions} from '../identity/public.ts';
import {resolveScope,purchaseReadLocations} from '../locations/public.ts';
import {ApiFault} from '../../platform/http-fault.ts';
import {reconcilePurchaseIssue} from './purchase-settlement-policy.ts';
import type {PurchaseIssueFacts} from './purchase-settlement-policy.ts';
type Header={id:string;location_id:string;supplier_id:string;supplier_invoice_display:string;payable_minor:string;paid_minor:string;supplier_snapshot:{name?:unknown};registration_snapshot:{locationName?:unknown}};
type AllocationTotals={recorded_payment_minor:string;payment_count:string;max_ordinal:string};
export type PurchaseReturnPresence=(tx:Tx,originalPurchaseRef:string)=>Promise<boolean>;
function reviewRequired(){return new ApiFault(409,{code:'SETTLEMENT_REVIEW_REQUIRED',message:'This purchase payment history requires review before recording a payment.'});}
function label(value:unknown,max=120):string{if(typeof value!=='string'||value!==value.trim()||!value||[...value].length>max||/[\u0000-\u001f\u007f-\u009f\p{Surrogate}]/u.test(value))throw reviewRequired();return value;}

export async function lockOriginalSettlementPurchase(tx:Tx,a:AuthorizedIdentity,purchaseValue:unknown,returnPresence?:PurchaseReturnPresence){
 requireActions(a,'purchases.view','purchases.cost_view','purchases.settlement.view','purchases.settlement.record');
 const purchaseRef=id(purchaseValue,'invoice');
 if(!returnPresence)throw reviewRequired();
 const allowed=purchaseReadLocations(tx,a).clearSelect().select('l.id');
 const hint=await tx('purchases_document').where({id:purchaseRef,state:'COMPLETED'}).whereIn('location_id',allowed).first('location_id') as {location_id:string}|undefined;
 if(!hint)throw absent();
 const scope=await resolveScope(a,'purchases.settlement.record',hint.location_id,'ACTIVE_WRITE',tx);
 if(scope.id!==hint.location_id||scope.type!=='BRANCH'&&scope.type!=='WAREHOUSE')throw denied();
 const h=await tx('purchases_document').where({id:purchaseRef,location_id:scope.id,state:'COMPLETED'}).forUpdate().first('id','location_id','supplier_id','supplier_invoice_display','payable_minor','paid_minor','supplier_snapshot','registration_snapshot') as Header|undefined;
 if(!h)throw absent();
 if(await returnPresence(tx,purchaseRef)!==false)throw reviewRequired();
 const sums=await tx('purchases_payment').where({document_id:purchaseRef}).select(tx.raw('coalesce(sum(amount_minor::numeric),0)::text AS recorded_payment_minor'),tx.raw('count(*)::text AS payment_count'),tx.raw('coalesce(max(ordinal),0)::text AS max_ordinal')).first() as AllocationTotals|undefined;
 if(!sums)throw reviewRequired();
 const issue:PurchaseIssueFacts={payableMinor:h.payable_minor,paidMinor:h.paid_minor,recordedPaymentMinor:sums.recorded_payment_minor,paymentCount:sums.payment_count,maxOrdinal:sums.max_ordinal};
 const reconciled=reconcilePurchaseIssue(issue);
 return {purchaseRef,locationId:scope.id,supplierId:h.supplier_id,invoiceDisplay:label(h.supplier_invoice_display),partyName:label(h.supplier_snapshot?.name),locationName:label(h.registration_snapshot?.locationName),issue,reconciled,hasCommittedReturn:false as const};
}
