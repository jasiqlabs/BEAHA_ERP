import type {ComplaintCreate,ComplaintEdit,ComplaintResolve,ComplaintSummary,ComplaintDetail,ComplaintPage,ComplaintCounts,ComplaintLookupCandidate,ComplaintHistoryPage,ComplaintBranchOptions,OperationResult} from '@beaha/contracts';
import {RequestFault} from '../../shared/api.ts';
import {array,bad,boolean,params,read,record,segment,string,write} from '../identity/admin-api.ts';
function accessChanged():never{throw new RequestFault(409,{code:'WORKSPACE_ACCESS_CHANGED',message:'Your complaint access changed. Refresh your permissions.'});}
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
 if(allowedActions.some(k=>!actions.includes(k)))return accessChanged();
 if(!/^CMP-[1-9][0-9]{0,18}$/.test(numberDisplay)||!/^\+91 •{6}[0-9]{4}$/.test(mobileDisplay)||!allowedActions.includes('complaints.view')||new Set(allowedActions).size!==allowedActions.length||allowedActions.some(k=>!['complaints.view','complaints.history','complaints.edit','complaints.resolve'].includes(k)))return bad();
 return {id:uuid(x.id),numberDisplay,branchId:uuid(x.branchId),branchName:label(x.branchName),customerName:label(x.customerName,120),mobileDisplay,productName:label(x.productName,160),kind:kind(x.kind),state:state(x.state),version:version(x.version),createdAt:instant(x.createdAt),allowedActions};
}
function count(v:unknown){const s=string(v);if(!/^(0|[1-9][0-9]{0,18})$/.test(s)||BigInt(s)>9223372036854775807n)return bad();return s;}
export function parseComplaintCounts(v:unknown):ComplaintCounts{const x=record(v),total=count(x.total),pending=count(x.pending),resolved=count(x.resolved);if(BigInt(total)!==BigInt(pending)+BigInt(resolved))return bad();return {total,pending,resolved};}
export function parseComplaintPage(v:unknown,actions:readonly string[]):ComplaintPage{
 if(!actions.includes('complaints.view'))return accessChanged();
 const x=record(v),items=array(x.items,v=>summary(v,actions));if(items.length>50||new Set(items.map(i=>i.id)).size!==items.length)return bad();
 const canCount=actions.includes('complaints.dashboard.view');if(canCount!==(x.counts!==undefined))return accessChanged();
 const counts=canCount?parseComplaintCounts(x.counts):undefined;
 if(counts&&BigInt(items.length)>BigInt(counts.total))return bad();
 return {items,nextCursor:cursor(x.nextCursor),...(counts?{counts}:{})};
}
export function parseComplaintDetail(v:unknown,id:string,actions:readonly string[]):ComplaintDetail{
 const x=record(v),r=summary(x,actions),m=mobile(x.mobile),serial=nullable(x.serial,120),verifiedDevice=boolean(x.verifiedDevice);
 const verifiedSale=boolean(x.verifiedSale),canEdit=r.allowedActions.includes('complaints.edit'),canResolve=r.allowedActions.includes('complaints.resolve');
 if(r.id!==id||!r.mobileDisplay.endsWith(m.slice(-4))||verifiedDevice&&!serial||r.state==='RESOLVED'&&(canEdit||canResolve))return bad();
 const resolution=x.resolution===null?null:(()=>{const q=record(x.resolution);return {notes:label(q.notes,2000),at:instant(q.at)};})();
 if((r.state==='RESOLVED')!==Boolean(resolution))return bad();
 let editSource:ComplaintDetail['editSource'];
 if(canEdit){const e=record(x.editSource),optionalId=(v:unknown)=>v===null?null:uuid(v);
  if(Object.keys(e).some(k=>!['customerId','skuId','unitId','sourceSaleId'].includes(k)))return bad();
  editSource={customerId:optionalId(e.customerId),skuId:optionalId(e.skuId),unitId:optionalId(e.unitId),sourceSaleId:optionalId(e.sourceSaleId)};
  if(Boolean(editSource.unitId)!==verifiedDevice||Boolean(editSource.sourceSaleId)!==verifiedSale||editSource.unitId&&!editSource.skuId||editSource.sourceSaleId&&(!editSource.customerId||!editSource.skuId)||Object.values(editSource).some(Boolean)&&!actions.includes('complaints.lookup')||(editSource.customerId||editSource.sourceSaleId)&&!actions.includes('customers.lookup'))return bad();
 }else if(x.editSource!==undefined)return bad();
 let sourceInvoice:ComplaintDetail['sourceInvoice'];if(x.sourceInvoice!==undefined){if(!verifiedSale||!actions.includes('sales.invoice.view'))return bad();const q=record(x.sourceInvoice);if(Object.keys(q).some(k=>!['id','label'].includes(k)))return bad();sourceInvoice={id:uuid(q.id),label:label(q.label,120)};}
 return {...r,mobile:m,address:label(x.address,500),brandName:nullable(x.brandName,120),companyName:nullable(x.companyName,120),categoryName:nullable(x.categoryName,120),serial,imei:x.imei===null?null:imei(x.imei),description:label(x.description,2000),verifiedDevice,verifiedSale,resolution,...(editSource?{editSource}:{}),...(sourceInvoice?{sourceInvoice}:{})};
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
function changed(v:unknown,id:string,expectedVersion:string){const r=confirmed(v);if(r.resultRef!==id||BigInt(r.resultVersion)!==BigInt(version(expectedVersion))+1n)return bad();return r;}
export type ComplaintFilters={branchIds?:string;from?:string;to?:string;state?:'PENDING'|'RESOLVED';search?:string;skuId?:string;product?:string;brand?:string;category?:string;customerId?:string};
export const complaintApi={
 async list(filters:ComplaintFilters,cursorValue:string|undefined,actions:readonly string[]){return parseComplaintPage(await read('/complaints'+params({...filters,cursor:cursorValue})),actions);},
 async dashboard(filters:ComplaintFilters){return parseComplaintCounts(await read('/complaints/dashboard'+params(filters)));},
 async detail(id:string,actions:readonly string[]){return parseComplaintDetail(await read('/complaints/'+segment(id)),id,actions);},
 async branches(search:string,action:'complaints.create'|'complaints.view'='complaints.create'):Promise<ComplaintBranchOptions>{const r=record(await read('/complaints/options/branches'+params({search,action}))),items=array(r.items,v=>{const x=record(v);return {id:uuid(x.id),name:label(x.name),active:boolean(x.active)};});if(items.length>50||new Set(items.map(i=>i.id)).size!==items.length||(action==='complaints.create'&&items.some(i=>!i.active)))return bad();return {items};},
 async lookup(branchId:string,type:'CUSTOMER_MOBILE'|'SERIAL_OR_IMEI',identifier:string){return parseComplaintLookup(await read('/complaints/lookup'+params({branchId,type,identifier})),type);},
 async create(body:ComplaintCreate,csrf:string){return registration(await write('/complaints','POST',body,csrf));},
 async edit(id:string,body:ComplaintEdit,csrf:string){return changed(await write('/complaints/'+segment(id),'PATCH',body,csrf),id,body.expectedVersion);},
 async resolve(id:string,body:ComplaintResolve,csrf:string){return changed(await write('/complaints/'+segment(id)+'/resolve','POST',body,csrf),id,body.expectedVersion);},
 async operation(key:string,action:string,target?:{id:string;expectedVersion:string}){if(action!=='complaints.create'&&action!=='complaints.edit'&&action!=='complaints.resolve')return bad();const value=await read('/complaints/operations/'+segment(key)+params({action}));if(action==='complaints.create')return registration(value);if(!target)return bad();return changed(value,target.id,target.expectedVersion);},
 async history(id:string,cursorValue?:string):Promise<ComplaintHistoryPage>{const x=record(await read('/complaints/'+segment(id)+'/history'+params({cursor:cursorValue}))),items=array(x.items,(v):ComplaintHistoryPage['items'][number]=>{const h=record(v),action=h.action;if(action!=='CREATE'&&action!=='EDIT'&&action!=='RESOLVE')return bad();return {action,at:instant(h.at),version:version(h.version)};});if(items.length>50||items.some((h,i)=>i>0&&BigInt(h.version)>=BigInt(items[i-1]!.version)))return bad();return {items,nextCursor:cursor(x.nextCursor)};}
};
