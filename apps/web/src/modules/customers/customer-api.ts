import type {CustomerMinimal,CustomerDetail,CustomerPage,CustomerCreate,CustomerCreateResult,OperationResult} from '@beaha/contracts';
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
function detail(v:unknown):CustomerDetail{
 const x=record(v),mobile=string(x.mobile),address=x.address===null?null:string(x.address),allowedActions=array(x.allowedActions,string);
 if(!/^\+91[6-9][0-9]{9}$/.test(mobile)||allowedActions.some(k=>![C.view,C.edit,C.correct].some(a=>a===k))||new Set(allowedActions).size!==allowedActions.length||address!==null&&[...address].length>500)return bad();
 return {...minimal(v),mobile,address,version:version(x.version),allowedActions};
}
function confirmation(v:unknown):OperationResult{
 const x=record(v);if(x.state!=='CONFIRMED')return bad();
 return {state:'CONFIRMED',resultRef:uuid(x.resultRef),resultVersion:version(x.resultVersion)};
}
export const customerApi={
 async list(locationId:string,search:string,cursor:string|null):Promise<CustomerPage>{
  const x=record(await read('/customers'+params({locationId,search,cursor,limit:25}))),items=array(x.items,minimal);
  if(items.length>25||new Set(items.map(r=>r.id)).size!==items.length)return bad();
  return {items,nextCursor:x.nextCursor===null?null:string(x.nextCursor)};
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
 async operation(key:string,action:string):Promise<OperationResult>{return confirmation(await read('/customers/operations/'+segment(key)+params({action})));},
};
