import type {CustomerMinimal,CustomerDirectoryItem,CustomerDetail,CustomerPage,CustomerCreate,CustomerCreateResult,CustomerEdit,CustomerCorrection,OperationResult} from '@beaha/contracts';
import {record,string,array,params,segment,read,write,bad} from '../identity/admin-api.ts';
export const C={view:'customers.view',lookup:'customers.lookup',create:'customers.create',edit:'customers.edit',correct:'customers.correct_mobile'} as const;
export function validMobile(value:string){return /^[+0-9 -]{1,40}$/.test(value)&&/^(?:\+91)?[6-9][0-9]{9}$/.test(value.replace(/[ -]/g,''));}
function uuid(v:unknown){const s=string(v);if(!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(s))return bad();return s;}
function version(v:unknown){const s=string(v);if(!/^[1-9][0-9]{0,18}$/.test(s)||BigInt(s)>9223372036854775807n)return bad();return s;}
function minimal(v:unknown):CustomerMinimal{
 const x=record(v),name=string(x.name),mobileDisplay=string(x.mobileDisplay);
 if(!name.trim()||[...name].length>120||!/^\+91 •{6}[0-9]{4}$/.test(mobileDisplay))return bad();
 return {id:uuid(x.id),name,mobileDisplay};
}
function directoryItem(v:unknown):CustomerDirectoryItem{
 const x=record(v),base=minimal(v);
 const address=Object.hasOwn(x,'address')?(x.address===null?null:string(x.address)):undefined;
 const createdAt=Object.hasOwn(x,'createdAt')?string(x.createdAt):undefined;
 if(address!==undefined&&address!==null&&[...address].length>500)return bad();
 if(createdAt!==undefined&&(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(createdAt)||!Number.isFinite(Date.parse(createdAt))||new Date(createdAt).toISOString()!==createdAt))return bad();
 return {...base,...(address!==undefined?{address}:{}),...(createdAt!==undefined?{createdAt}:{})};
}
function detail(v:unknown):CustomerDetail{
 const x=record(v),allowedActions=array(x.allowedActions,string);
 const mobile=Object.hasOwn(x,'mobile')?string(x.mobile):undefined,address=Object.hasOwn(x,'address')?(x.address===null?null:string(x.address)):undefined;
 if((mobile!==undefined&&!/^\+91[6-9][0-9]{9}$/.test(mobile))||!allowedActions.length||allowedActions.some(k=>![C.view,C.edit,C.correct].some(a=>a===k))||new Set(allowedActions).size!==allowedActions.length||address!==undefined&&address!==null&&[...address].length>500)return bad();
 const allowMobile=allowedActions.some(k=>k===C.view||k===C.correct),allowAddress=allowedActions.some(k=>k===C.view||k===C.edit);
 if(allowMobile!==(mobile!==undefined)||allowAddress!==(address!==undefined))return bad();
 return {...minimal(v),...(mobile!==undefined?{mobile}:{}),...(address!==undefined?{address}:{}),version:version(x.version),allowedActions};
}
function confirmation(v:unknown):OperationResult{
 const x=record(v);if(x.state!=='CONFIRMED')return bad();
 return {state:'CONFIRMED',resultRef:uuid(x.resultRef),resultVersion:version(x.resultVersion)};
}
export type CustomerDirectoryFilters={createdPeriod:''|'this_month'|'last_month';purchaseActivity:''|'purchased'|'not_purchased';storeCredit:''|'positive'|'none'};
function directorySummary(v:unknown):NonNullable<CustomerPage['summary']>{
 const x=record(v);
 function count(value:unknown):number{if(typeof value!=='number'||!Number.isSafeInteger(value)||value<0)return bad();return value;}
 const total=count(x.total),newThisMonth=count(x.newThisMonth),purchasingCustomers=Object.hasOwn(x,'purchasingCustomers')?count(x.purchasingCustomers):undefined,storeCreditCustomers=Object.hasOwn(x,'storeCreditCustomers')?count(x.storeCreditCustomers):undefined;
 if(newThisMonth>total||(purchasingCustomers!==undefined&&purchasingCustomers>total)||(storeCreditCustomers!==undefined&&storeCreditCustomers>total))return bad();
 return {total,newThisMonth,...(purchasingCustomers!==undefined?{purchasingCustomers}:{}),...(storeCreditCustomers!==undefined?{storeCreditCustomers}:{})};
}
export const customerApi={
 async list(locationId:string,search:string,cursor:string|null,filters?:CustomerDirectoryFilters):Promise<CustomerPage>{
  const x=record(await read('/customers'+params({locationId,search,cursor,limit:25,...(filters?{includeSummary:'true',...filters}:{})}))),items=array(x.items,directoryItem);
  if(items.length>25||new Set(items.map(r=>r.id)).size!==items.length)return bad();
  return {items,nextCursor:x.nextCursor===null?null:string(x.nextCursor),...(Object.hasOwn(x,'summary')?{summary:directorySummary(x.summary)}:{})};
 },
 async lookup(locationId:string,mobile:string):Promise<CustomerMinimal|null>{
  const x=await read('/customers/lookup'+params({locationId,mobile}));return x===null?null:minimal(x);
 },
 async create(body:CustomerCreate,csrf:string):Promise<CustomerCreateResult>{
  const x=record(await write('/customers','POST',body,csrf)),receipt=confirmation(x);
  const customer=x.customer===null?null:Object.hasOwn(record(x.customer),'version')?detail(x.customer):minimal(x.customer);
  if(customer&&(customer.id!==receipt.resultRef||'version'in customer&&customer.version!==receipt.resultVersion))return bad();
  return {...receipt,customer};
 },
 async detail(id:string,locationId:string):Promise<CustomerDetail>{
  const r=detail(await read('/customers/'+segment(id)+params({locationId})));if(r.id!==id)return bad();return r;
 },
 async edit(id:string,body:CustomerEdit,csrf:string):Promise<OperationResult>{
  const r=confirmation(await write('/customers/'+segment(id),'PATCH',body,csrf));if(r.resultRef!==id)return bad();return r;
 },
 async correct(id:string,body:CustomerCorrection,csrf:string):Promise<OperationResult>{
  const r=confirmation(await write('/customers/'+segment(id)+'/correct-mobile','POST',body,csrf));if(r.resultRef!==id)return bad();return r;
 },
 async operation(key:string,action:string):Promise<OperationResult>{return confirmation(await read('/customers/operations/'+segment(key)+params({action})));},
};
