import type {SupplierCreate,SupplierEdit,SupplierStatus,SupplierView,SupplierOption,PurchaseProductOption,PurchaseDraftCreate,PurchaseDraftEdit,PurchaseDraftSummary,PurchaseDraftDetail,PurchaseDraftLineView,PurchaseProposedPayment,OperationResult} from '@beaha/contracts';
import {record,string,boolean,array,params,segment,read,write,bad,page} from '../identity/admin-api.ts';
export const P={view:'purchases.view',create:'purchases.create',edit:'purchases.edit',cost:'purchases.cost_view',enter:'purchases.cost_enter',payment:'purchases.payment_record',suppliers:'suppliers.view',lookup:'suppliers.lookup',addSupplier:'suppliers.create',editSupplier:'suppliers.edit',status:'suppliers.status'} as const;
function uuid(v:unknown){const s=string(v);if(!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(s))return bad();return s;}
function minor(v:unknown){const s=string(v);if(!/^(0|[1-9][0-9]{0,18})$/.test(s)||BigInt(s)>9223372036854775807n)return bad();return s;}
function revision(v:unknown){const s=minor(v);if(s==='0')return bad();return s;}
function qty(v:unknown){const s=string(v);if(!/^(0|[1-9][0-9]{0,11})(\.[0-9]{1,6})?$/.test(s))return bad();return s;}
const nullable=(v:unknown)=>v===null?null:string(v);
function kind(v:unknown){if(v!=='GOODS'&&v!=='SERVICE')return bad();return v;}
function supplier(v:unknown):SupplierView{const x=record(v);return {id:uuid(x.id),name:string(x.name),mobile:nullable(x.mobile),address:nullable(x.address),active:boolean(x.active),version:revision(x.version),allowedActions:array(x.allowedActions,string)};}
function supplierOption(v:unknown):SupplierOption{const x=record(v);return {id:uuid(x.id),name:string(x.name)};}
function product(v:unknown):PurchaseProductOption{const x=record(v);return {skuId:uuid(x.skuId),productName:string(x.productName),kind:kind(x.kind),serialized:boolean(x.serialized),units:array(x.units,u=>{const y=record(u);return {unitId:uuid(y.unitId),name:string(y.name),numerator:revision(y.numerator),denominator:revision(y.denominator)};})};}
function summary(v:unknown):PurchaseDraftSummary{const x=record(v);if(x.state!=='DRAFT')return bad();return {id:uuid(x.id),supplierId:uuid(x.supplierId),supplierName:string(x.supplierName),invoiceDisplay:string(x.invoiceDisplay),invoiceDate:string(x.invoiceDate),locationId:uuid(x.locationId),locationName:string(x.locationName),state:'DRAFT',version:revision(x.version),allowedActions:array(x.allowedActions,string)};}
function line(v:unknown):PurchaseDraftLineView{const x=record(v);return {skuId:uuid(x.skuId),unitId:uuid(x.unitId),productName:string(x.productName),unitLabel:string(x.unitLabel),kind:x.kind===null?null:kind(x.kind),serialized:x.serialized===null?null:boolean(x.serialized),active:boolean(x.active),qty:qty(x.qty),baseQty:qty(x.baseQty),numerator:revision(x.numerator),denominator:revision(x.denominator),serials:array(x.serials,u=>{const y=record(u);return {serial:string(y.serial),imeis:array(y.imeis,string)};}),missingUnits:x.missingUnits===null?null:qty(x.missingUnits),...(Object.hasOwn(x,'unitCostMinor')?{unitCostMinor:minor(x.unitCostMinor),discountMinor:minor(x.discountMinor)}:{})};}
function proposal(v:unknown):PurchaseProposedPayment{const x=record(v);return {amountMinor:minor(x.amountMinor),modeLabel:string(x.modeLabel),reference:nullable(x.reference)};}
function receipt(v:unknown):OperationResult{const x=record(v);if(x.state!=='CONFIRMED')return bad();return {state:'CONFIRMED',resultRef:uuid(x.resultRef),resultVersion:revision(x.resultVersion)};}
function bounded<T>(v:unknown,parse:(v:unknown)=>T){const x=page(v,parse);if(x.items.length>25)return bad();return x;}
export const purchaseApi={
 async suppliers(locationId:string|undefined,search:string,cursor:string|null){return bounded(await read('/suppliers'+params({locationId,search,cursor,limit:25})),supplier);},
 async supplier(locationId:string|undefined,id:string){const x=supplier(await read('/suppliers/'+segment(id)+params({locationId})));if(x.id!==id)return bad();return x;},
 async supplierOptions(locationId:string,search:string,cursor:string|null){return bounded(await read('/suppliers/options'+params({locationId,search,cursor,limit:25})),supplierOption);},
 async products(locationId:string,action:string,search:string,cursor:string|null){return bounded(await read('/purchases/product-options'+params({locationId,action,search,cursor,limit:25})),product);},
 async list(locationId:string,invoiceSearch:string,cursor:string|null,from:string,to:string){const p=bounded(await read('/purchases'+params({locationIds:locationId,invoiceSearch,cursor,from,to,limit:25})),summary);if(p.items.some(x=>x.locationId!==locationId))return bad();return p;},
 async detail(id:string,locationId:string,showCost:boolean):Promise<PurchaseDraftDetail>{const x=record(await read('/purchases/'+segment(id))),s=summary(x);if(s.id!==id||s.locationId!==locationId||x.taxState!=='CONFIG_REQUIRED')return bad();const lines=array(x.lines,line).map(l=>{if(showCost)return l;const {unitCostMinor:_c,discountMinor:_d,...visible}=l;return visible;});return {...s,taxState:'CONFIG_REQUIRED',taxMessage:string(x.taxMessage),lines,...(showCost&&Object.hasOwn(x,'proposedPayments')?{proposedPayments:array(x.proposedPayments,proposal)}:{})};},
 async createSupplier(body:SupplierCreate,csrf:string){return receipt(await write('/suppliers','POST',body,csrf));},
 async editSupplier(id:string,body:SupplierEdit,csrf:string){const r=receipt(await write('/suppliers/'+segment(id),'PATCH',body,csrf));if(r.resultRef!==id)return bad();return r;},
 async statusSupplier(id:string,body:SupplierStatus,csrf:string){const r=receipt(await write('/suppliers/'+segment(id)+'/status','POST',body,csrf));if(r.resultRef!==id)return bad();return r;},
 async create(body:PurchaseDraftCreate,csrf:string){return receipt(await write('/purchases','POST',body,csrf));},
 async edit(id:string,body:PurchaseDraftEdit,csrf:string){const r=receipt(await write('/purchases/'+segment(id),'PATCH',body,csrf));if(r.resultRef!==id)return bad();return r;},
 async operation(key:string,action:string){return receipt(await read('/purchases/operations/'+segment(key)+params({action})));},
};
