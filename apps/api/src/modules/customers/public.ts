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

import {requireActions,requireAdminKeys} from '../identity/public.ts';
import {customerSourceBucket,sourceLimit} from './customer-lookup-policy.ts';
import {admitCustomerLookup} from './customer-lookup-rate.ts';
import {normalizeCustomerMobile} from './customer-input.ts';
/** Receiving complaint lookup keeps the existing shared actor/source rate limit.
 * Caller must commit a denied admission before translating it to a safe 429. */
export async function complaintCustomerMatches(tx:Tx,actor:AuthorizedIdentity,branchValue:string,mobile:unknown,source:unknown,env:Readonly<Record<string,string|undefined>>=process.env){
 requireActions(actor,'complaints.view','complaints.lookup','customers.lookup');
 const scope=await resolveScope(actor,'complaints.lookup',id(branchValue,'branchId'),'CURRENT_READ',tx);
 if(scope.type!=='BRANCH')throw denied();
 const number=normalizeCustomerMobile(mobile);
 if(!await admitComplaintLookup(tx,actor,branchValue,source,env))return {allowed:false as const,items:[]};
 const rows=await tx<CustomerRow>('customers_customer').where({mobile_e164:number}).select('id','name','mobile_e164','address').orderBy('id').limit(51);
 if(rows.length>50)throw denied();
 return {allowed:true as const,items:rows.map(r=>({customerId:r.id,name:r.name,mobile:r.mobile_e164,address:r.address}))};
}

/** Both device and mobile lookups consume the same bounded actor/source admission. */
export async function admitComplaintLookup(tx:Tx,actor:AuthorizedIdentity,branchValue:string,source:unknown,env:Readonly<Record<string,string|undefined>>=process.env){
 requireActions(actor,'complaints.view','complaints.lookup','customers.lookup');
 const scope=await resolveScope(actor,'complaints.lookup',id(branchValue,'branchId'),'CURRENT_READ',tx);
 if(scope.type!=='BRANCH')throw denied();
 return admitCustomerLookup(tx,actor.user.id,customerSourceBucket(requireAdminKeys(env).operation,source),sourceLimit(env.CUSTOMER_LOOKUP_SOURCE_PER_MINUTE));
}

/** Customer names only for an already scope-filtered wallet report page; no contacts or balances. */
export async function walletReportNames(tx:Tx,a:AuthorizedIdentity,refs:readonly string[]){
 requireActions(a,'reports.wallet.view');if(refs.length>50)throw denied();const ids=[...new Set(refs.map(r=>id(r,'customerId')))];
 if(!ids.length)return new Map<string,string>();
 const rows=await tx('customers_customer').whereIn('id',ids).select('id','name') as {id:string;name:string}[];
 if(rows.length!==ids.length)throw denied();return new Map(rows.map(r=>[r.id,r.name]));
}

/** Minimal label for already scoped wallet fact customer references only. */
export function walletReportChoiceNames(tx:Tx,a:AuthorizedIdentity,ids:ReturnType<Tx['queryBuilder']>){
 requireActions(a,'reports.wallet.view');return tx('customers_customer').whereIn('id',ids).select('id','name as label');
}

/** Minimal identity for already authorized wallet directory fact rows, not a customer search.
 * Receiving wallet owner must scope ledger rows before passing their bounded page IDs. */
export async function walletDirectoryCustomers(tx:Tx,a:AuthorizedIdentity,refs:readonly string[]){
 requireActions(a,'wallet.history_view','customers.lookup','customers.view');if(refs.length>50)throw denied();
 const ids=[...new Set(refs.map(r=>id(r,'customerId')))];if(!ids.length)return new Map<string,ReturnType<typeof minimalCustomer>>();
 const rows=await tx<CustomerRow>('customers_customer').whereIn('id',ids).select('id','name','mobile_e164');
 if(rows.length!==ids.length)throw denied();return new Map(rows.map(row=>[row.id,minimalCustomer(row)]));
}
