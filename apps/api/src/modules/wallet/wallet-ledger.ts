import {randomUUID} from 'node:crypto';
import {absent,assertSamePayload,changeDigest,denied,nextVersion,requireActions} from '../identity/public.ts';
import type {AuthorizedIdentity,Tx} from '../identity/public.ts';
import {walletCustomer} from '../customers/public.ts';
import {ApiFault} from '../../platform/http-fault.ts';
import {CREDIT,BALANCE} from './wallet-input.ts';
import {amountMinor} from './wallet-input.ts';
import {calculateWallet} from './wallet-policy.ts';
import type {WalletDirection} from './wallet-policy.ts';
export type Account={customer_id:string;balance_minor:string;version:string;updated_at:Date};
export type Entry={id:string;customer_id:string;location_id:string;actor_id:string;amount_minor:string;account_version:string;source_kind:string;source_ref:string;payload_digest:Buffer};
export type Receipt={actor_id:string;action_key:string;request_key:string;location_id:string;payload_digest:Buffer;entry_id:string};
export async function currentWallet(tx:Tx,customerId:string){const a=await tx<Account>('wallet_account').where({customer_id:customerId}).first();return {balanceMinor:a?String(a.balance_minor):'0',version:a?String(a.version):'0'};}
export async function walletReceipt(tx:Tx,a:AuthorizedIdentity,action:string,key:string){return tx<Receipt>('wallet_operation').where({actor_id:a.user.id,action_key:action,request_key:key}).first();}
export async function receiptEntry(tx:Tx,r:Receipt){const e=await tx<Entry>('wallet_entry').where({id:r.entry_id}).first();if(!e||e.actor_id!==r.actor_id||e.location_id!==r.location_id)throw absent();return e;}
export async function manualConfirmation(tx:Tx,a:AuthorizedIdentity,e:Entry){
 await walletCustomer(a,e.location_id,e.customer_id,tx,CREDIT);
 return {confirmed:true as const,entryRef:e.id,amountMinor:String(e.amount_minor),...(a.actions.includes(BALANCE)?{currentBalance:await currentWallet(tx,e.customer_id)}:{})};
}
export function walletConflict():never{throw new ApiFault(409,{code:'WALLET_OPERATION_CONFLICT',message:'This request or source was already used for different details. Check the original result.'});}
type SourceKind='MANUAL_CREDIT'|'SALE_DEBIT'|'RETURN_CREDIT';
const movementRules={
 MANUAL_CREDIT:{action:CREDIT,direction:'CREDIT',extra:[]},
 SALE_DEBIT:{action:'sales.pos.complete',direction:'DEBIT',extra:['sales.pos.payment_record']},
 RETURN_CREDIT:{action:'sales_returns.complete',direction:'CREDIT',extra:['sales_returns.credit_record',CREDIT]}
} as const;
type MovementInput={locationId:string;amountMinor:string;requestKey:string;sourceRef:string};
async function authorizeMovement(tx:Tx,a:AuthorizedIdentity,kind:SourceKind,location:string,customer:string,lock=false){
 const rule=movementRules[kind];requireActions(a,rule.action,...rule.extra);
 await walletCustomer(a,location,customer,tx,rule.action,lock);
}
async function movementConfirmation(tx:Tx,a:AuthorizedIdentity,e:Entry,kind:SourceKind){
 await authorizeMovement(tx,a,kind,e.location_id,e.customer_id);
 return {confirmed:true as const,entryRef:e.id,amountMinor:String(e.amount_minor),...(a.actions.includes(BALANCE)?{currentBalance:await currentWallet(tx,e.customer_id)}:{})};
}
/** No independent transaction: caller must retain the identity guard, canonical source/customer
 * locks and roll back its entire unit of work on any thrown fault. Only receiving owner supplies source. */
export async function postWalletMovement(tx:Tx,a:AuthorizedIdentity,target:string,x:MovementInput,kind:SourceKind,key:Buffer){
 const rule=movementRules[kind],amount=amountMinor(x.amountMinor);
 await authorizeMovement(tx,a,kind,x.locationId,target,kind==='MANUAL_CREDIT');
 const digest=changeDigest(key,rule.action,target,{actor:a.user.id,locationId:x.locationId,customerId:target,sourceKind:kind,sourceRef:x.sourceRef,amountMinor:amount});
 // Serialize logical key first, then unique business source, then central account.
 await tx.raw('SELECT pg_advisory_xact_lock(hashtextextended(?,0))',['wallet|operation|'+a.user.id+'|'+rule.action+'|'+x.requestKey]);
 await tx.raw('SELECT pg_advisory_xact_lock(hashtextextended(?,0))',['wallet|'+kind+'|'+x.sourceRef]);
 const old=await walletReceipt(tx,a,rule.action,x.requestKey);
 if(old){
  const e=await receiptEntry(tx,old);await authorizeMovement(tx,a,kind,e.location_id,e.customer_id);
  if(old.location_id!==x.locationId)throw denied();
  assertSamePayload(old.payload_digest,digest);
  if(e.source_kind!==kind||e.source_ref!==x.sourceRef||e.customer_id!==target)walletConflict();
  return movementConfirmation(tx,a,e,kind);
 }
 if(await tx('wallet_entry').where({source_kind:kind,source_ref:x.sourceRef}).first('id'))walletConflict();
 if(rule.direction==='CREDIT')await tx('wallet_account').insert({customer_id:target,balance_minor:'0',version:'1'}).onConflict('customer_id').ignore();
 const account=await tx<Account>('wallet_account').where({customer_id:target}).forUpdate().first();
 if(!account){if(rule.direction==='DEBIT')throw new ApiFault(422,{code:'WALLET_INSUFFICIENT_BALANCE',field:'amountMinor',message:'Available store credit is insufficient. Review payment.'});throw absent();}
 const calc=calculateWallet(String(account.balance_minor),amount,rule.direction);
 if(calc.status!=='OK')throw new ApiFault(422,{code:'WALLET_'+calc.status,field:'amountMinor',message:calc.message});
 const version=nextVersion(String(account.version)),ref=randomUUID();
 const update=tx('wallet_account').where({customer_id:target,version:account.version});
 if(rule.direction==='DEBIT')update.where('balance_minor','>=',amount);
 if(await update.update({balance_minor:calc.balanceMinor,version,updated_at:tx.raw('clock_timestamp()')})!==1)walletConflict();
 const entry:Entry={id:ref,customer_id:target,location_id:x.locationId,actor_id:a.user.id,amount_minor:calc.amountMinor,account_version:version,source_kind:kind,source_ref:x.sourceRef,payload_digest:digest};
 await tx('wallet_entry').insert({...entry,kind:rule.direction,balance_after_minor:calc.balanceMinor});
 await tx('wallet_operation').insert({actor_id:a.user.id,action_key:rule.action,request_key:x.requestKey,location_id:x.locationId,payload_digest:digest,entry_id:ref});
 await tx('wallet_audit').insert({id:randomUUID(),actor_id:a.user.id,location_id:x.locationId,entry_id:ref,event_key:rule.action,request_key:x.requestKey});
 return movementConfirmation(tx,a,entry,kind);
}
export async function postManualCredit(tx:Tx,a:AuthorizedIdentity,target:string,x:{locationId:string;amountMinor:string;requestKey:string},key:Buffer){
 return postWalletMovement(tx,a,target,{...x,sourceRef:x.requestKey},'MANUAL_CREDIT',key);
}
