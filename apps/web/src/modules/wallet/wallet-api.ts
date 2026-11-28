import type {WalletBalance,WalletCreditInput,WalletCreditReceipt,WalletCurrentBalance} from '@beaha/contracts';
import {bad,record,string,segment,read,write,params} from '../identity/admin-api.ts';
export const W={credit:'wallet.credit',balance:'wallet.balance_view',history:'wallet.history_view'} as const;
const MAX=9223372036854775807n;
function ref(v:unknown){const s=string(v);if(!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(s))return bad();return s;}
function minor(v:unknown,positive=false){const s=string(v);if(!/^(0|[1-9][0-9]{0,18})$/.test(s)||BigInt(s)>MAX||positive&&s==='0')return bad();return s;}
function balance(v:unknown):WalletCurrentBalance{const x=record(v),balanceMinor=minor(x.balanceMinor),version=minor(x.version);if(version==='0'&&balanceMinor!=='0')return bad();return {balanceMinor,version};}
export function creditReceipt(v:unknown,allowBalance:boolean,expected?:string):WalletCreditReceipt{
 const x=record(v),amountMinor=minor(x.amountMinor,true);if(x.confirmed!==true||expected!==undefined&&expected!==amountMinor||!allowBalance&&Object.hasOwn(x,'currentBalance'))return bad();
 return {confirmed:true,entryRef:ref(x.entryRef),amountMinor,...(Object.hasOwn(x,'currentBalance')?{currentBalance:balance(x.currentBalance)}:{})};
}
export function inrMinor(v:string):string|null{
 if(!/^(?:0|[1-9][0-9]{0,16})(?:\.[0-9]{1,2})?$/.test(v))return null;
 const [w,f='']=v.split('.'),n=BigInt(w)*100n+BigInt(f.padEnd(2,'0'));return n>0n&&n<=MAX?n.toString():null;
}
export function inrText(v:string){const n=BigInt(v);return '₹'+(n/100n).toLocaleString('en-IN')+'.'+(n%100n).toString().padStart(2,'0');}
export function illustrativeBalance(current:string,amount:string){const n=BigInt(current)+BigInt(amount);return n<=MAX?n.toString():null;}
export const walletApi={
 async balance(id:string,locationId:string):Promise<WalletBalance>{const x=record(await read('/wallet/customers/'+segment(id)+'/balance'+params({locationId})));if(ref(x.customerId)!==id)return bad();return {customerId:id,...balance(x)};},
 async credit(id:string,input:WalletCreditInput,csrf:string,allowBalance:boolean){return creditReceipt(await write('/wallet/customers/'+segment(id)+'/credit','POST',input,csrf),allowBalance,input.amountMinor);},
 async operation(key:string,action:string,allowBalance:boolean){if(action!==W.credit)return bad();return creditReceipt(await read('/wallet/operations/'+segment(key)+params({action})),allowBalance);}
};
