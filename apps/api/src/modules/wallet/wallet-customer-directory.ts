import {denied,requireActions} from '../identity/public.ts';
import type {AuthorizedIdentity,Tx} from '../identity/public.ts';
import {resolveScope} from '../locations/public.ts';
import {BALANCE} from './wallet-input.ts';
/** Central balance membership only, authorized exactly as the existing balance endpoint.
 * Return an object rather than a thenable query directly: keep the set in SQL. */
export async function creditCustomerIds(tx:Tx,a:AuthorizedIdentity,branchId:string){
 requireActions(a,'customers.view','customers.lookup',BALANCE);
 const scope=await resolveScope(a,BALANCE,branchId,'CURRENT_READ',tx);
 if(scope.type!=='BRANCH')throw denied();
 return {ids:tx('wallet_account').where('balance_minor','>',0).distinct('customer_id')};
}
