import type {ComplaintCreate,ComplaintSummary,ComplaintDetail,ComplaintPage,ComplaintLookupCandidate,ComplaintHistoryPage,ComplaintBranchOptions,OperationResult} from '@beaha/contracts';
import {array,bad,boolean,params,read,record,segment,string,write} from '../identity/admin-api.ts';
function uuid(v:unknown){const s=string(v);return /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(s)?s.toLowerCase():bad();}
function label(v:unknown,max=500){const s=string(v);return s.trim()&&[...s].length<=max&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(s)?s:bad();}
function nullable(v:unknown,max=500){return v===null?null:label(v,max);}
function mobile(v:unknown){const s=string(v);return /^\+91[6-9][0-9]{9}$/.test(s)?s:bad();}
function imei(v:unknown){const s=string(v);return /^[0-9]{15}$/.test(s)?s:bad();}
function version(v:unknown){const s=string(v);return /^[1-9][0-9]{0,18}$/.test(s)&&BigInt(s)<=9223372036854775807n?s:bad();}
function instant(v:unknown){const s=string(v);return Number.isFinite(Date.parse(s))?s:bad();}
function cursor(v:unknown){if(v===null)return null;const s=string(v);return s.length<=4096&&/^[A-Za-z0-9_-]+$/.test(s)?s:bad();}
const kind=(v:unknown)=>v==='WARRANTY'||v==='SERVICE'?v:bad();
const state=(v:unknown)=>v==='PENDING'||v==='RESOLVED'?v:bad();
function summary(v:unknown,actions:readonly string[]):ComplaintSummary{
 const x=record(v),numberDisplay=string(x.numberDisplay),mobileDisplay=string(x.mobileDisplay),allowedActions=array(x.allowedActions,string);
 if(!/^CMP-[1-9][0-9]{0,18}$/.test(numberDisplay)||!/^\+91 •{6}[0-9]{4}$/.test(mobileDisplay)||!allowedActions.includes('complaints.view')||new Set(allowedActions).size!==allowedActions.length||allowedActions.some(k=>!actions.includes(k)||!['complaints.view','complaints.history','complaints.edit','complaints.resolve'].includes(k)))return bad();
 return {id:uuid(x.id),numberDisplay,branchId:uuid(x.branchId),branchName:label(x.branchName),customerName:label(x.customerName,120),mobileDisplay,productName:label(x.productName,160),kind:kind(x.kind),state:state(x.state),version:version(x.version),createdAt:instant(x.createdAt),allowedActions};
}
export function parseComplaintPage(v:unknown,actions:readonly string[]):ComplaintPage{
 const x=record(v),items=array(x.items,v=>summary(v,actions));if(items.length>50||new Set(items.map(i=>i.id)).size!==items.length)return bad();return {items,nextCursor:cursor(x.nextCursor)};
}
export function parseComplaintDetail(v:unknown,id:string,actions:readonly string[]):ComplaintDetail{
 const x=record(v),r=summary(x,actions),m=mobile(x.mobile),serial=nullable(x.serial,120),verifiedDevice=boolean(x.verifiedDevice);
 if(r.id!==id||!r.mobileDisplay.endsWith(m.slice(-4))||verifiedDevice&&!serial)return bad();
 return {...r,mobile:m,address:label(x.address,500),brandName:nullable(x.brandName,120),companyName:nullable(x.companyName,120),categoryName:nullable(x.categoryName,120),serial,imei:x.imei===null?null:imei(x.imei),description:label(x.description,2000),verifiedDevice,verifiedSale:boolean(x.verifiedSale)};
}
export function parseComplaintLookup(v:unknown,type:'CUSTOMER_MOBILE'|'SERIAL_OR_IMEI'):ComplaintLookupCandidate[]{
 const x=record(v);
 const items=array(x.items,(value):ComplaintLookupCandidate=>{
  const r=record(value);
  const customer=r.customerId===undefined?{}:{customerId:uuid(r.customerId),name:label(r.name,120),mobile:mobile(r.mobile),address:nullable(r.address,500)};
  if(type==='CUSTOMER_MOBILE'){if(!customer.customerId||Object.keys(r).some(k=>!['customerId','name','mobile','address'].includes(k)))return bad();return customer;}
  const keys=['customerId','name','mobile','address','skuId','productName','brandName','categoryName','unitId','serial','imeis','sourceSaleId','sourceInvoiceLabel'];if(Object.keys(r).some(k=>!keys.includes(k)))return bad();
  const sourceSaleId=r.sourceSaleId===null?null:uuid(r.sourceSaleId),sourceInvoiceLabel=nullable(r.sourceInvoiceLabel,120),imeis=array(r.imeis,imei);
  if(Boolean(sourceSaleId)!==Boolean(sourceInvoiceLabel)||Boolean(sourceSaleId)!==Boolean(customer.customerId)||imeis.length>50||new Set(imeis).size!==imeis.length)return bad();
  return {...customer,skuId:uuid(r.skuId),productName:label(r.productName,160),brandName:nullable(r.brandName,120),categoryName:nullable(r.categoryName,120),unitId:uuid(r.unitId),serial:label(r.serial,120),imeis,sourceSaleId,sourceInvoiceLabel};
 });
 if(items.length>50||new Set(items.map(i=>type==='CUSTOMER_MOBILE'?i.customerId:i.unitId)).size!==items.length)return bad();return items;
}
function confirmed(v:unknown):OperationResult{const r=record(v);if(r.state!=='CONFIRMED')return bad();return {state:'CONFIRMED',resultRef:uuid(r.resultRef),resultVersion:version(r.resultVersion)};}
function registration(v:unknown){const r=confirmed(v);if(r.resultVersion!=='1')return bad();return r;}
export const complaintApi={
 async list(search:string,cursorValue:string|undefined,actions:readonly string[]){return parseComplaintPage(await read('/complaints'+params({search,cursor:cursorValue})),actions);},
 async detail(id:string,actions:readonly string[]){return parseComplaintDetail(await read('/complaints/'+segment(id)),id,actions);},
 async branches(search:string):Promise<ComplaintBranchOptions>{const r=record(await read('/complaints/options/branches'+params({search}))),items=array(r.items,v=>{const x=record(v);return {id:uuid(x.id),name:label(x.name),active:boolean(x.active)};});if(items.length>50||new Set(items.map(i=>i.id)).size!==items.length||items.some(i=>!i.active))return bad();return {items};},
 async lookup(branchId:string,type:'CUSTOMER_MOBILE'|'SERIAL_OR_IMEI',identifier:string){return parseComplaintLookup(await read('/complaints/lookup'+params({branchId,type,identifier})),type);},
 async create(body:ComplaintCreate,csrf:string){return registration(await write('/complaints','POST',body,csrf));},
 async operation(key:string,action:string){return registration(await read('/complaints/operations/'+segment(key)+params({action})));},
 async history(id:string,cursorValue?:string):Promise<ComplaintHistoryPage>{const x=record(await read('/complaints/'+segment(id)+'/history'+params({cursor:cursorValue}))),items=array(x.items,(v)=>{const h=record(v);if(h.action!=='CREATE'&&h.action!=='EDIT'&&h.action!=='RESOLVE')return bad();return {action:h.action,at:instant(h.at),version:version(h.version)};});if(items.length>50||items.some((h,i)=>i>0&&BigInt(h.version)>=BigInt(items[i-1]!.version)))return bad();return {items,nextCursor:cursor(x.nextCursor)};}
};
