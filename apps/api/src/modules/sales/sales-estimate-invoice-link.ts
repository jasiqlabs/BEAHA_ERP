import type {AuthorizedIdentity,Tx} from '../identity/public.ts';
import {saleReadBranches} from '../locations/public.ts';
/** Minimal invoice link for an already scoped estimate. Never bypass invoice view or branch scope. */
export async function estimateInvoiceLink(tx:Tx,a:AuthorizedIdentity,saleId:string,branchId:string,customerId:string){
 if(!a.actions.includes('sales.invoice.view'))return undefined;
 const sale=await tx('sales_document as s').join(saleReadBranches(tx,a,'sales.invoice.view').as('b'),'b.id','s.branch_id').where({'s.id':saleId,'s.branch_id':branchId,'s.customer_id':customerId,'s.assembly_state':'COMPLETED'}).select('s.id','s.invoice_display').first() as {id:string;invoice_display:string}|undefined;
 if(!sale||typeof sale.invoice_display!=='string'||!sale.invoice_display.trim())return undefined;
 return {id:sale.id,invoiceDisplay:sale.invoice_display};
}
