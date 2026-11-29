/** BE-06 public owner surface. No HTTP, future owner import, history query or foreign write.
 * Call only inside the current identity-authorized receiving transaction and canonical
 * branch -> customer -> subsequent owner lock order.
 */
import {denied,id} from '../identity/public.ts';
import type {AuthorizedIdentity,Tx} from '../identity/public.ts';
import {resolveScope} from '../locations/public.ts';
import {minimalCustomer} from './customer-policy.ts';
import type {CustomerRow} from './customer-policy.ts';
import {permittedCustomerPurpose} from './customer-purpose.ts';
import type {CustomerPurpose} from './customer-purpose.ts';
export type {CustomerPurpose} from './customer-purpose.ts';
import {ApiFault} from '../../platform/http-fault.ts';

async function scopedCustomer(actor:AuthorizedIdentity,locationId:string,customerId:string,trx:Tx,purpose:CustomerPurpose,lock=false):Promise<CustomerRow>{
 if(!permittedCustomerPurpose(purpose,actor.actions))throw denied();
 try{
  const scope=await resolveScope(actor,purpose,id(locationId,'locationId'),'CURRENT_READ',trx);
  if(scope.type!=='BRANCH')throw denied();
  const target=id(customerId,'customerId');
  const q=trx<CustomerRow>('customers_customer').where({id:target}).select('id','name','mobile_e164','address','version');
  const row=await (lock?q.forShare():q).first();
  if(!row)throw denied();
  return row;
 }catch(error){if(error instanceof ApiFault&&error.status===404)throw denied();throw error;}
}
/** Minimal selected identity only, never a broad directory or raw contact record. */
export async function resolveCustomer(actor:AuthorizedIdentity,locationId:string,customerId:string,trx:Tx,purpose:CustomerPurpose){
 return minimalCustomer(await scopedCustomer(actor,locationId,customerId,trx,purpose));
}
/** Contact snapshot for the approved billing/booking/complaint purpose only.
 * Receiving owner must validate actual document/source scope and persist its immutable snapshot.
 */
export async function customerSnapshot(actor:AuthorizedIdentity,locationId:string,customerId:string,trx:Tx,purpose:CustomerPurpose){
 const row=await scopedCustomer(actor,locationId,customerId,trx,purpose,true);
 return {id:row.id,name:row.name,mobile:row.mobile_e164,address:row.address,version:String(row.version)};
}

/** Wallet customer-purpose projection. No address, raw mobile or customer directory.
 * Caller holds the actual current authorization guard; history can include currently granted inactive branches. */
export async function walletCustomer(actor:AuthorizedIdentity,locationId:string,customerId:string,tx:Tx,purpose:'wallet.credit'|'wallet.balance_view'|'wallet.history_view',lock=false){
 if(!['wallet.credit','wallet.balance_view','wallet.history_view'].includes(purpose)||!actor.actions.includes(purpose)||!actor.actions.includes('customers.lookup'))throw denied();
 try{
  const scope=await resolveScope(actor,purpose,id(locationId,'locationId'),purpose==='wallet.history_view'?'HISTORICAL_READ':'CURRENT_READ',tx);
  if(scope.type!=='BRANCH')throw denied();
  const q=tx<CustomerRow>('customers_customer').where({id:id(customerId,'customerId')}).select('id','name','mobile_e164');
  const row=await (lock?q.forShare():q).first();if(!row)throw denied();return minimalCustomer(row);
 }catch(error){if(error instanceof ApiFault&&error.status===404)throw denied();throw error;}
}


/** Shared contact input normalization for authorized document owners; no customer query. */
export {normalizeCustomerMobile,CustomerInputError} from './customer-input.ts';

import type {CustomerService} from './customer-service.ts';
export type SaleCustomerLookup=Pick<CustomerService,'lookupForSale'>;
export type EstimateCustomerLookup=Pick<CustomerService,'lookupForEstimate'>;
