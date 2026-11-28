import {absent,denied,id,requireAdminKeys} from '../identity/public.ts';
import type {IdentityAuthService} from '../identity/public.ts';
import {walletCustomer} from '../customers/public.ts';
import {CREDIT,BALANCE,creditInput,fields} from './wallet-input.ts';
import {currentWallet,manualConfirmation,postManualCredit,receiptEntry,walletConflict,walletReceipt} from './wallet-ledger.ts';
type Req={token:unknown;csrf?:unknown};type Env=Readonly<Record<string,string|undefined>>;
export class WalletService{
 constructor(private readonly auth:IdentityAuthService,private readonly env:Env){}
 balance(req:Req,value:unknown,input:unknown){
  const target=id(value,'customerId'),q=fields(input,['locationId']),locationId=id(q.locationId,'locationId');
  return this.auth.authorize(req.token,{actions:[BALANCE,'customers.lookup'],interactive:true},async(tx,a)=>{await walletCustomer(a,locationId,target,tx,BALANCE);return {customerId:target,...await currentWallet(tx,target)};});
 }
 async credit(req:Req,value:unknown,input:unknown){
  const target=id(value,'customerId'),x=creditInput(input),key=requireAdminKeys(this.env).operation;
  try{return await this.auth.authorize(req.token,{actions:[CREDIT,'customers.lookup'],mutation:true,csrf:req.csrf},(tx,a)=>postManualCredit(tx,a,target,x,key));}
  catch(e){if(e&&typeof e==='object'&&'code'in e&&e.code==='23505')walletConflict();throw e;}
 }
 operation(req:Req,value:unknown,input:unknown){
  const key=id(value,'requestKey'),q=fields(input,['action']);if(q.action!==CREDIT)throw denied();
  return this.auth.authorize(req.token,{actions:[CREDIT,'customers.lookup'],interactive:true},async(tx,a)=>{const r=await walletReceipt(tx,a,CREDIT,key);if(!r)throw absent();return manualConfirmation(tx,a,await receiptEntry(tx,r));});
 }
}
