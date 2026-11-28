import type {Tx} from '../identity/public.ts';
import {ACTOR_LOOKUP_LIMIT} from './customer-lookup-policy.ts';

/** Atomic database window; one row per actor or bounded keyed source bucket.
 * A failed admission returns false rather than throwing inside the transaction.
 */
const admitSql = "INSERT INTO customers_lookup_window(scope_kind,scope_key,window_start,count) VALUES (?,?,statement_timestamp(),1) ON CONFLICT(scope_kind,scope_key) DO UPDATE SET window_start=CASE WHEN customers_lookup_window.window_start <= statement_timestamp()-interval '60 seconds' THEN statement_timestamp() ELSE customers_lookup_window.window_start END,count=CASE WHEN customers_lookup_window.window_start <= statement_timestamp()-interval '60 seconds' THEN 1 ELSE customers_lookup_window.count+1 END WHERE customers_lookup_window.window_start <= statement_timestamp()-interval '60 seconds' OR customers_lookup_window.count < ? RETURNING count";
async function admit(tx:Tx,kind:'ACTOR'|'SOURCE',key:string,limit:number):Promise<boolean>{
  const r=await tx.raw(admitSql,[kind,key,limit]);
  return r.rows.length===1;
}
export async function admitCustomerLookup(tx:Tx,actorId:string,bucket:string,sourceCap:number){
  // Consistent lock order: actor then source; actor denied means no source or customer query.
  if(!await admit(tx,'ACTOR',actorId,ACTOR_LOOKUP_LIMIT))return false;
  return admit(tx,'SOURCE',bucket,sourceCap);
}
