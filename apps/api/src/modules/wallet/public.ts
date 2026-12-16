/** BE11 owner-only contracts, not HTTP endpoints. Receiving BE13/16 must verify
 * the actual locked sale/return document and abort the same authorized UoW on rejection.
 * No future source import, registration, independent wallet commit or arbitrary public debit. */
import type {AuthorizedIdentity,Tx} from '../identity/public.ts';
import {assertSamePayload,changeDigest,denied,id,requireAdminKeys} from '../identity/public.ts';
import {resolveScope} from '../locations/public.ts';
import {walletCustomer} from '../customers/public.ts';
import {ApiFault} from '../../platform/http-fault.ts';
import {amountMinor,BALANCE,CREDIT} from './wallet-input.ts';
import {appendWalletMovement,currentWallet,receiptEntry,walletConflict,walletReceipt} from './wallet-ledger.ts';
import type {Entry} from './wallet-ledger.ts';
import {permitsWalletSource,WALLET_SOURCE_POLICY,walletSourceLocks} from './wallet-owner-policy.ts';
import type {OwnerSource} from './wallet-owner-policy.ts';
type Env=Readonly<Record<string,string|undefined>>;
type SourceContext={actor:AuthorizedIdentity;branchId:string;customerId:string;amountMinor:string;requestKey:string};
export type WalletSaleDebit=SourceContext&{saleRef:string};
export type WalletReturnCredit=SourceContext&{returnRef:string};
export type WalletOwnerConfirmation={status:'CONFIRMED';entryRef:string;amountMinor:string;currentBalance?:{balanceMinor:string;version:string}};
function activeActor(a:AuthorizedIdentity){return a.user.active&&a.role.active&&a.user.role_id===a.role.id;}
async function authorizeSource(tx:Tx,a:AuthorizedIdentity,source:OwnerSource,branchId:string,customerId:string,lock=false){
 if(!activeActor(a)||!permitsWalletSource(source,a.actions))throw denied();
 const scope=await resolveScope(a,WALLET_SOURCE_POLICY[source].action,branchId,'ACTIVE_WRITE',tx);
 if(scope.type!=='BRANCH')throw denied();
 await walletCustomer(a,branchId,customerId,tx,source==='SALE_DEBIT'?BALANCE:CREDIT,lock);
}
async function confirmation(tx:Tx,a:AuthorizedIdentity,e:Entry):Promise<WalletOwnerConfirmation>{
 return {status:'CONFIRMED',entryRef:e.id,amountMinor:String(e.amount_minor),...(a.actions.includes(BALANCE)?{currentBalance:await currentWallet(tx,e.customer_id)}:{})};
}
export async function getBalance(actor:AuthorizedIdentity,branchId:string,customerId:string,tx:Tx){
 if(!activeActor(actor))throw denied();
 const branch=id(branchId,'branchId'),customer=id(customerId,'customerId');
 await walletCustomer(actor,branch,customer,tx,BALANCE);
 return currentWallet(tx,customer);
}
async function post(source:OwnerSource,input:SourceContext,sourceValue:string,tx:Tx,env:Env):Promise<WalletOwnerConfirmation>{
 const a=input.actor;
 if(!activeActor(a)||!permitsWalletSource(source,a.actions))throw denied();
 const locationId=id(input.branchId,'branchId'),customerId=id(input.customerId,'customerId'),sourceRef=id(sourceValue,'sourceRef'),requestKey=id(input.requestKey,'requestKey'),amount=amountMinor(input.amountMinor);
 const policy=WALLET_SOURCE_POLICY[source];
 await authorizeSource(tx,a,source,locationId,customerId,true);
 const digest=changeDigest(requireAdminKeys(env).operation,policy.action,customerId,{actor:a.user.id,locationId,customerId,sourceKind:source,sourceRef,amountMinor:amount});
 for(const lock of walletSourceLocks(source,sourceRef,a.user.id,requestKey))await tx.raw('SELECT pg_advisory_xact_lock(hashtextextended(?,0))',[lock]);
 const old=await walletReceipt(tx,a,policy.action,requestKey);
 if(old){
  const e=await receiptEntry(tx,old);
  await authorizeSource(tx,a,source,e.location_id,e.customer_id);
  if(old.location_id!==locationId)throw denied();
  if(e.source_kind!==source||e.source_ref!==sourceRef||e.customer_id!==customerId)walletConflict();
  assertSamePayload(old.payload_digest,digest);
  return confirmation(tx,a,e);
 }
 if(await tx('wallet_entry').where({source_kind:source,source_ref:sourceRef}).first('id'))walletConflict();
 try{
  const e=await appendWalletMovement(tx,a,{customerId,locationId,amountMinor:amount,requestKey,sourceKind:source,sourceRef,action:policy.action,direction:policy.kind,digest});
  return confirmation(tx,a,e);
 }catch(e){
  if(e&&typeof e==='object'&&'code'in e&&e.code==='23505')throw new ApiFault(409,{code:'WALLET_OPERATION_CONFLICT',message:'This request or source was already used. Check the original result.'});
  throw e;
 }
}
export function debitForSale(input:WalletSaleDebit,tx:Tx,env:Env){return post('SALE_DEBIT',input,input.saleRef,tx,env);}
export function creditForReturn(input:WalletReturnCredit,tx:Tx,env:Env){return post('RETURN_CREDIT',input,input.returnRef,tx,env);}

export {walletReport} from './wallet-report.ts';
export {walletReportChoices} from './report-choices.ts';

export {creditCustomerIds} from './wallet-customer-directory.ts';
