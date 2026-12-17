import type {WalletBalance,WalletCreditInput,WalletCreditReceipt,WalletCurrentBalance,WalletHistoryPage,WalletHistoryEntry,WalletDirectoryPage,WalletDirectoryEntry} from '@beaha/contracts';
import {bad,record,string,page,segment,read,write,params} from '../identity/admin-api.ts';
export const W={credit:'wallet.credit',balance:'wallet.balance_view',history:'wallet.history_view'} as const;
const MAX=9223372036854775807n;
function ref(v:unknown){const s=string(v);if(!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(s))return bad();return s;}
function minor(v:unknown,positive=false){const s=string(v);if(!/^(0|[1-9][0-9]{0,18})$/.test(s)||BigInt(s)>MAX||positive&&s==='0')return bad();return s;}
function exactFields(x:Record<string,unknown>,required:readonly string[],optional:readonly string[]=[]){if(required.some(k=>!Object.hasOwn(x,k))||Object.keys(x).some(k=>!required.includes(k)&&!optional.includes(k)))return bad();}
function balance(v:unknown):WalletCurrentBalance{const x=record(v);exactFields(x,['balanceMinor','version']);const balanceMinor=minor(x.balanceMinor),version=minor(x.version);if(version==='0'&&balanceMinor!=='0')return bad();return {balanceMinor,version};}
export function creditReceipt(v:unknown,allowBalance:boolean,expected?:string):WalletCreditReceipt{
 const x=record(v);exactFields(x,['confirmed','entryRef','amountMinor'],allowBalance?['currentBalance']:[]);const amountMinor=minor(x.amountMinor,true);if(x.confirmed!==true||expected!==undefined&&expected!==amountMinor||!allowBalance&&Object.hasOwn(x,'currentBalance'))return bad();
 return {confirmed:true,entryRef:ref(x.entryRef),amountMinor,...(Object.hasOwn(x,'currentBalance')?{currentBalance:balance(x.currentBalance)}:{})};
}
export function inrMinor(v:string):string|null{
 if(!/^(?:0|[1-9][0-9]{0,16})(?:\.[0-9]{1,2})?$/.test(v))return null;
 const [w,f='']=v.split('.'),n=BigInt(w)*100n+BigInt(f.padEnd(2,'0'));return n>0n&&n<=MAX?n.toString():null;
}
export function inrText(v:string){const raw=BigInt(v),n=raw<0n?-raw:raw;return (raw<0n?'−':'')+'₹'+(n/100n).toLocaleString('en-IN')+'.'+(n%100n).toString().padStart(2,'0');}
export function illustrativeBalance(current:string,amount:string){const n=BigInt(current)+BigInt(amount);return n<=MAX?n.toString():null;}
export function historyPage(v:unknown):WalletHistoryPage{
 const x=record(v);exactFields(x,['netMinor','items','nextCursor']);const netMinor=string(x.netMinor);if(!/^(0|-?[1-9][0-9]{0,39})$/.test(netMinor)||Object.hasOwn(x,'balanceMinor')||Object.hasOwn(x,'currentBalance'))return bad();
 const p=page(v,raw=>{const e=record(raw);exactFields(e,['entryRef','direction','amountMinor','locationName','sourceLabel','referenceDisplay','at']);const direction=e.direction,sourceLabel=string(e.sourceLabel),at=string(e.at),d=new Date(at);
  if(direction!=='CREDIT'&&direction!=='DEBIT'||!Number.isFinite(+d)||d.toISOString()!==at||!['Manual credit','Sale debit','Return credit'].includes(sourceLabel)||((sourceLabel==='Sale debit')!==(direction==='DEBIT'))||Object.hasOwn(e,'balanceAfterMinor')||Object.hasOwn(e,'balance_after_minor'))return bad();
  const referenceDisplay=e.referenceDisplay===null?null:string(e.referenceDisplay);if(referenceDisplay!==null&&(referenceDisplay.length>120||/^[0-9a-f-]{36}$/i.test(referenceDisplay)))return bad();
  return {entryRef:ref(e.entryRef),direction,amountMinor:minor(e.amountMinor,true),locationName:string(e.locationName),sourceLabel,referenceDisplay,at} satisfies WalletHistoryEntry;
 });
 if(p.items.length>25||new Set(p.items.map(e=>e.entryRef)).size!==p.items.length||p.nextCursor!==null&&!/^[A-Za-z0-9_-]{1,4096}$/.test(p.nextCursor))return bad();
 return {...p,netMinor};
}

export type WalletDirectoryFilters={customerId?:string;locationIds?:string;from?:string;to?:string;direction?:'CREDIT'|'DEBIT'|'ALL';source?:'MANUAL_CREDIT'|'RETURN_CREDIT'|'SALE_DEBIT'};
function aggregate(v:unknown,signed=false){
 const s=string(v);if(!(signed?/^(0|-?[1-9][0-9]{0,39})$/:/^(0|[1-9][0-9]{0,39})$/).test(s))return bad();return s;
}
function businessLabel(v:unknown,max:number){const s=string(v);if(!s.trim()||[...s].length>max||/[\u0000-\u001f\u007f]/u.test(s)||/^[0-9a-f-]{36}$/i.test(s))return bad();return s;}
export function directoryPage(v:unknown,filters:WalletDirectoryFilters={}):WalletDirectoryPage{
 const x=record(v);exactFields(x,['creditMinor','debitMinor','netMinor','creditCount','customerCount','items','nextCursor']);
 const creditMinor=aggregate(x.creditMinor),debitMinor=aggregate(x.debitMinor),netMinor=aggregate(x.netMinor,true),creditCount=aggregate(x.creditCount),customerCount=aggregate(x.customerCount);
 if(BigInt(creditMinor)-BigInt(debitMinor)!==BigInt(netMinor)||BigInt(customerCount)>BigInt(creditCount)||(creditCount==='0')!==(creditMinor==='0')||(creditCount==='0')!==(customerCount==='0'))return bad();
 const direction=filters.direction??'CREDIT';
 if(direction==='CREDIT'&&debitMinor!=='0'||direction==='DEBIT'&&creditMinor!=='0')return bad();
 const p=page(v,raw=>{
  const e=record(raw);exactFields(e,['entryRef','direction','amountMinor','locationName','sourceLabel','referenceDisplay','at','customer','actorDisplay']);
  const {customer:rawCustomer,actorDisplay:rawActor,...entry}=e;
  const h=historyPage({netMinor:'0',items:[entry],nextCursor:null}).items[0]!;
  const customer=record(rawCustomer);exactFields(customer,['id','name','mobileDisplay']);
  const id=ref(customer.id),name=businessLabel(customer.name,120),mobileDisplay=string(customer.mobileDisplay);
  if(!/^\+91 •{6}[0-9]{4}$/.test(mobileDisplay)||filters.customerId&&id!==filters.customerId||direction!=='ALL'&&h.direction!==direction)return bad();
  const source=filters.source;
  if(source&&h.sourceLabel!==({MANUAL_CREDIT:'Manual credit',RETURN_CREDIT:'Return credit',SALE_DEBIT:'Sale debit'} as const)[source])return bad();
  return {...h,customer:{id,name,mobileDisplay},actorDisplay:businessLabel(rawActor,120)} satisfies WalletDirectoryEntry;
 });
 if(p.items.length>25||new Set(p.items.map(e=>e.entryRef)).size!==p.items.length||p.nextCursor!==null&&!/^[A-Za-z0-9_-]{1,4096}$/.test(p.nextCursor))return bad();
 const credits=p.items.filter(e=>e.direction==='CREDIT'),debits=p.items.filter(e=>e.direction==='DEBIT');
 if(BigInt(credits.length)>BigInt(creditCount)||BigInt(new Set(credits.map(e=>e.customer.id)).size)>BigInt(customerCount)||credits.reduce((sum,e)=>sum+BigInt(e.amountMinor),0n)>BigInt(creditMinor)||debits.reduce((sum,e)=>sum+BigInt(e.amountMinor),0n)>BigInt(debitMinor))return bad();
 return {creditMinor,debitMinor,netMinor,creditCount,customerCount,...p};
}
export const walletApi={
 async directory(filters:WalletDirectoryFilters,cursor:string|null):Promise<WalletDirectoryPage>{return directoryPage(await read('/wallet/credit-directory'+params({...filters,cursor,limit:25})),filters);},
 async balance(id:string,locationId:string):Promise<WalletBalance>{const x=record(await read('/wallet/customers/'+segment(id)+'/balance'+params({locationId})));exactFields(x,['customerId','balanceMinor','version']);if(ref(x.customerId)!==id)return bad();return {customerId:id,...balance({balanceMinor:x.balanceMinor,version:x.version})};},
 async history(id:string,filters:{locationIds?:string;from?:string;to?:string},cursor:string|null){return historyPage(await read('/wallet/customers/'+segment(id)+'/entries'+params({...filters,cursor,limit:25})));},
 async historyBranches(search:string,cursor:string|null){const raw=record(await read('/wallet/history-branches'+params({search,cursor,limit:25})));exactFields(raw,['items','nextCursor']);const p=page(raw,v=>{const x=record(v);exactFields(x,['id','name']);return {id:ref(x.id),name:string(x.name)};});if(p.items.length>25||new Set(p.items.map(e=>e.id)).size!==p.items.length||p.nextCursor!==null&&!/^[A-Za-z0-9_-]{1,4096}$/.test(p.nextCursor))return bad();return p;},
 async credit(id:string,input:WalletCreditInput,csrf:string,allowBalance:boolean){return creditReceipt(await write('/wallet/customers/'+segment(id)+'/credit','POST',input,csrf),allowBalance,input.amountMinor);},
 async operation(key:string,action:string,allowBalance:boolean){if(action!==W.credit)return bad();return creditReceipt(await read('/wallet/operations/'+segment(key)+params({action})),allowBalance);}
};
