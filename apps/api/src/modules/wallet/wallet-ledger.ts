import {noteWorkspaceChange} from '../../platform/workspace-changes.ts';
import {randomUUID} from 'node:crypto';
import {absent,assertSamePayload,changeDigest,denied,nextVersion} from '../identity/public.ts';
import type {AuthorizedIdentity,Tx} from '../identity/public.ts';
import {walletCustomer} from '../customers/public.ts';
import {ApiFault} from '../../platform/http-fault.ts';
import {CREDIT,BALANCE} from './wallet-input.ts';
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
/** Shared append-only writer. Caller has already checked current scope and serialized
 * the logical operation and source. Any thrown fault must abort the whole UoW. */
export async function appendWalletMovement(tx:Tx,a:AuthorizedIdentity,x:{customerId:string;locationId:string;amountMinor:string;requestKey:string;sourceKind:'MANUAL_CREDIT'|'SALE_DEBIT'|'RETURN_CREDIT';sourceRef:string;action:string;direction:WalletDirection;digest:Buffer}){
 if(x.direction==='CREDIT')await tx('wallet_account').insert({customer_id:x.customerId,balance_minor:'0',version:'1'}).onConflict('customer_id').ignore();
 const account=await tx<Account>('wallet_account').where({customer_id:x.customerId}).forUpdate().first();
 if(!account){if(x.direction==='DEBIT')throw new ApiFault(422,{code:'WALLET_INSUFFICIENT_BALANCE',field:'amountMinor',message:'Available store credit is insufficient. Review payment.'});throw absent();}
 const calc=calculateWallet(String(account.balance_minor),x.amountMinor,x.direction);
 if(calc.status!=='OK')throw new ApiFault(422,{code:'WALLET_'+calc.status,field:'amountMinor',message:calc.message});
 const version=nextVersion(String(account.version)),ref=randomUUID();
 const update=tx('wallet_account').where({customer_id:x.customerId,version:account.version});
 if(x.direction==='DEBIT')update.where('balance_minor','>=',x.amountMinor);
 if(await update.update({balance_minor:calc.balanceMinor,version,updated_at:tx.raw('clock_timestamp()')})!==1)walletConflict();
 const entry:Entry={id:ref,customer_id:x.customerId,location_id:x.locationId,actor_id:a.user.id,amount_minor:calc.amountMinor,account_version:version,source_kind:x.sourceKind,source_ref:x.sourceRef,payload_digest:x.digest};
 await tx('wallet_entry').insert({...entry,kind:x.direction,balance_after_minor:calc.balanceMinor});
 await tx('wallet_operation').insert({actor_id:a.user.id,action_key:x.action,request_key:x.requestKey,location_id:x.locationId,payload_digest:x.digest,entry_id:ref});
 noteWorkspaceChange(tx,x.locationId,'wallet');
 await tx('wallet_audit').insert({id:randomUUID(),actor_id:a.user.id,location_id:x.locationId,entry_id:ref,event_key:x.action,request_key:x.requestKey});
 return entry;
}
export async function postManualCredit(tx:Tx,a:AuthorizedIdentity,target:string,x:{locationId:string;amountMinor:string;requestKey:string},key:Buffer){
 await walletCustomer(a,x.locationId,target,tx,CREDIT,true);
 const source=x.requestKey,digest=changeDigest(key,CREDIT,target,{actor:a.user.id,locationId:x.locationId,customerId:target,sourceKind:'MANUAL_CREDIT',sourceRef:source,amountMinor:x.amountMinor});
 for(const lock of ['wallet|MANUAL_CREDIT|'+source,'wallet|operation|'+a.user.id+'|'+CREDIT+'|'+x.requestKey].sort())await tx.raw('SELECT pg_advisory_xact_lock(hashtextextended(?,0))',[lock]);
 const old=await walletReceipt(tx,a,CREDIT,x.requestKey);
 if(old){const e=await receiptEntry(tx,old);await walletCustomer(a,old.location_id,e.customer_id,tx,CREDIT);if(old.location_id!==x.locationId)throw denied();assertSamePayload(old.payload_digest,digest);return manualConfirmation(tx,a,e);}
 if(await tx('wallet_entry').where({source_kind:'MANUAL_CREDIT',source_ref:source}).first('id'))walletConflict();
 const e=await appendWalletMovement(tx,a,{customerId:target,locationId:x.locationId,amountMinor:x.amountMinor,requestKey:x.requestKey,sourceKind:'MANUAL_CREDIT',sourceRef:source,action:CREDIT,direction:'CREDIT',digest});
 return manualConfirmation(tx,a,e);
}
