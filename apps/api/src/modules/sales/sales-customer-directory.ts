import {requireActions} from '../identity/public.ts';
import type {AuthorizedIdentity,Tx} from '../identity/public.ts';
import {saleReadBranches} from '../locations/public.ts';
/** Receiving read-only membership, never documents or amounts. Current granted branches only;
 * one row per customer regardless of invoice count. */
export function purchasingCustomerIds(tx:Tx,a:AuthorizedIdentity){
 requireActions(a,'customers.view','sales.history.view');
 return tx('sales_document as s').join(saleReadBranches(tx,a,'sales.history.view').as('b'),'b.id','s.branch_id')
  .where('s.assembly_state','COMPLETED').whereNotNull('s.customer_id').distinct('s.customer_id');
}
