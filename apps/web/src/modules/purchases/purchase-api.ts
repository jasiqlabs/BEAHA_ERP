import {safeDisplayMessage} from '../../shared/api.ts';
import type {SupplierCreate,SupplierEdit,SupplierStatus,SupplierView,SupplierOption,PurchaseProductOption,PurchaseDraftCreate,PurchaseDraftEdit,PurchaseDraftSummary,PurchaseDraftDetail,PurchaseDraftLineView,PurchaseProposedPayment,OperationResult,PurchaseQuoteResult,PurchaseCompletionRequest,PurchaseQuoteLine,PurchaseSummary,PurchaseDocumentDetail,PurchaseCompletedLine,PurchaseCompletedSummary,PurchaseRecordedPayment,PurchaseLocationOption,PurchaseLegalOptions} from '@beaha/contracts';
import {record,string,boolean,number,array,auditSummary,params,segment,read,write,bad,page} from '../identity/admin-api.ts';
export const P={view:'purchases.view',create:'purchases.create',edit:'purchases.edit',cost:'purchases.cost_view',enter:'purchases.cost_enter',payment:'purchases.payment_record',complete:'purchases.complete',history:'purchases.history',suppliers:'suppliers.view',lookup:'suppliers.lookup',addSupplier:'suppliers.create',editSupplier:'suppliers.edit',status:'suppliers.status'} as const;
function uuid(v:unknown){const s=string(v);if(!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(s))return bad();return s;}
function minor(v:unknown){const s=string(v);if(!/^(0|[1-9][0-9]{0,18})$/.test(s)||BigInt(s)>9223372036854775807n)return bad();return s;}
function revision(v:unknown){const s=minor(v);if(s==='0')return bad();return s;}
function qty(v:unknown){const s=string(v);if(!/^(0|[1-9][0-9]{0,11})(\.[0-9]{1,6})?$/.test(s))return bad();return s;}
const nullable=(v:unknown)=>v===null?null:string(v);
function stateCode(v:unknown){const s=string(v);if(!/^[0-9]{2}$/.test(s))return bad();return s;}
function gstin(v:unknown){const s=nullable(v);if(s!==null&&!/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][A-Z0-9]Z[A-Z0-9]$/.test(s))return bad();return s;}
function legalOptions(v:unknown):PurchaseLegalOptions{const x=record(v),supplierStates=array(x.supplierStates,stateCode),places=array(x.places,p=>{const q=record(p);return {code:stateCode(q.code),label:string(q.label)};});if(supplierStates.length>100||places.length>100||new Set(supplierStates).size!==supplierStates.length||new Set(places.map(p=>p.code)).size!==places.length||places.some(p=>!p.label.trim()||p.label.length>120))return bad();return {supplierStates,places,locationRegistrationLabel:nullable(x.locationRegistrationLabel)};}
function kind(v:unknown): 'GOODS'|'SERVICE'{if(v!=='GOODS'&&v!=='SERVICE')return bad();return v;}
function supplier(v:unknown):SupplierView{const x=record(v);return {id:uuid(x.id),name:string(x.name),mobile:nullable(x.mobile),address:nullable(x.address),active:boolean(x.active),version:revision(x.version),allowedActions:array(x.allowedActions,string)};}
function supplierOption(v:unknown):SupplierOption{const x=record(v);return {id:uuid(x.id),name:string(x.name)};}
function product(v:unknown):PurchaseProductOption{const x=record(v);return {skuId:uuid(x.skuId),productName:string(x.productName),kind:kind(x.kind),serialized:boolean(x.serialized),units:array(x.units,u=>{const y=record(u);return {unitId:uuid(y.unitId),name:string(y.name),numerator:revision(y.numerator),denominator:revision(y.denominator)};})};}
export function purchaseSummary(v:unknown,showCost:boolean):PurchaseSummary{
 const x=record(v),common={id:uuid(x.id),supplierId:uuid(x.supplierId),supplierName:string(x.supplierName),invoiceDisplay:string(x.invoiceDisplay),invoiceDate:string(x.invoiceDate),locationId:uuid(x.locationId),locationName:string(x.locationName),version:revision(x.version),allowedActions:array(x.allowedActions,string)};
 if(x.state==='DRAFT')return {...common,state:'DRAFT'};
 if(x.state!=='COMPLETED')return bad();
 const amounts=showCost?{payableMinor:minor(x.payableMinor),paidMinor:minor(x.paidMinor),outstandingMinor:minor(x.outstandingMinor)}:undefined;
 if(amounts&&BigInt(amounts.paidMinor)+BigInt(amounts.outstandingMinor)!==BigInt(amounts.payableMinor))return bad();
 return {...common,state:'COMPLETED',...amounts,allowedActions:common.allowedActions.filter(k=>k!==P.edit&&k!==P.complete)};
}
function line(v:unknown):PurchaseDraftLineView{const x=record(v);return {skuId:uuid(x.skuId),unitId:uuid(x.unitId),productName:string(x.productName),unitLabel:string(x.unitLabel),kind:x.kind===null?null:kind(x.kind),serialized:x.serialized===null?null:boolean(x.serialized),active:boolean(x.active),qty:qty(x.qty),baseQty:qty(x.baseQty),numerator:revision(x.numerator),denominator:revision(x.denominator),serials:array(x.serials,u=>{const y=record(u);return {serial:string(y.serial),imeis:array(y.imeis,string)};}),missingUnits:x.missingUnits===null?null:qty(x.missingUnits),...(Object.hasOwn(x,'unitCostMinor')?{unitCostMinor:minor(x.unitCostMinor),discountMinor:minor(x.discountMinor)}:{})};}
function proposal(v:unknown):PurchaseProposedPayment{const x=record(v);return {amountMinor:minor(x.amountMinor),modeLabel:string(x.modeLabel),reference:nullable(x.reference)};}
function receipt(v:unknown):OperationResult{const x=record(v);if(x.state!=='CONFIRMED')return bad();return {state:'CONFIRMED',resultRef:uuid(x.resultRef),resultVersion:revision(x.resultVersion)};}
function bounded<T>(v:unknown,parse:(v:unknown)=>T){const x=page(v,parse);if(x.items.length>25)return bad();return x;}
function quoteLine(v:unknown):PurchaseQuoteLine{const x=record(v);return {productName:string(x.productName),qty:qty(x.qty),unitLabel:string(x.unitLabel),unitCostMinor:minor(x.unitCostMinor),discountMinor:minor(x.discountMinor),taxableMinor:minor(x.taxableMinor),taxMinor:minor(x.taxMinor),payableMinor:minor(x.payableMinor),components:array(x.components,v=>{const y=record(v);return {label:string(y.label),amountMinor:minor(y.amountMinor)};})};}
function quoteResult(v:unknown,expectedVersion:string):PurchaseQuoteResult{
 const x=record(v);if(x.state==='CONFIG_REQUIRED')return {state:'CONFIG_REQUIRED',message:safeDisplayMessage(string(x.message),'Review the purchase setup with your administrator.')};if(x.state!=='REVIEWED'||revision(x.expectedVersion)!==expectedVersion)return bad();
 const reviewedPolicyFingerprint=string(x.reviewedPolicyFingerprint);if(!/^[0-9a-f]{64}$/.test(reviewedPolicyFingerprint))return bad();
 const lines=array(x.lines,quoteLine),payableMinor=minor(x.payableMinor),paidMinor=minor(x.paidMinor),outstandingMinor=minor(x.outstandingMinor),taxMinor=minor(x.taxMinor);
 if(!lines.length||lines.length>100||BigInt(paidMinor)+BigInt(outstandingMinor)!==BigInt(payableMinor)||lines.reduce((n,l)=>n+BigInt(l.payableMinor),0n)!==BigInt(payableMinor)||lines.reduce((n,l)=>n+BigInt(l.taxMinor),0n)!==BigInt(taxMinor)||lines.some(l=>BigInt(l.taxableMinor)+BigInt(l.taxMinor)!==BigInt(l.payableMinor)||l.components.reduce((n,c)=>n+BigInt(c.amountMinor),0n)!==BigInt(l.taxMinor)))return bad();
 return {state:'REVIEWED',expectedVersion,reviewedPolicyFingerprint,lines,payableMinor,paidMinor,outstandingMinor,taxMinor};
}
function completedLine(v:unknown,showCost:boolean,showMovement:boolean):PurchaseCompletedLine{
 const x=record(v),common={skuId:uuid(x.skuId),unitId:uuid(x.unitId),productName:string(x.productName),unitLabel:string(x.unitLabel),kind:kind(x.kind),serialized:boolean(x.serialized),qty:qty(x.qty),baseQty:qty(x.baseQty),numerator:revision(x.numerator),denominator:revision(x.denominator),serials:array(x.serials,u=>{const y=record(u);return {serial:string(y.serial),imeis:array(y.imeis,string)};})};
 let amounts:Partial<PurchaseCompletedLine>={};
 if(showCost){if(x.classification!=='GST'&&x.classification!=='LAWFUL_NON_GST')return bad();const taxableMinor=minor(x.taxableMinor),taxMinor=minor(x.taxMinor),payableMinor=minor(x.payableMinor),components=array(x.components,v=>{const y=record(v);return {label:string(y.label),amountMinor:minor(y.amountMinor)};});if(BigInt(taxableMinor)+BigInt(taxMinor)!==BigInt(payableMinor)||components.reduce((n,c)=>n+BigInt(c.amountMinor),0n)!==BigInt(taxMinor))return bad();amounts={classification:x.classification,unitCostMinor:minor(x.unitCostMinor),discountMinor:minor(x.discountMinor),taxableMinor,taxMinor,payableMinor,components};}
 const contribution=showMovement&&Object.hasOwn(x,'stockContribution')?record(x.stockContribution):null;
 return {...common,...amounts,...(contribution?{stockContribution:{quantity:qty(contribution.quantity),unitCount:number(contribution.unitCount),movementCount:number(contribution.movementCount),movementRefs:array(contribution.movementRefs,uuid)}}:{})};
}
function recordedPayment(v:unknown):PurchaseRecordedPayment{const x=record(v),recordedAt=string(x.recordedAt);if(!Number.isFinite(Date.parse(recordedAt)))return bad();return {amountMinor:minor(x.amountMinor),modeLabel:string(x.modeLabel),reference:nullable(x.reference),recordedAt};}
export function purchaseDocument(v:unknown,id:string,locationId:string|undefined,showCost:boolean,showMovement:boolean):PurchaseDocumentDetail{
 const x=record(v),s=purchaseSummary(x,showCost);if(s.id!==id||(locationId&&s.locationId!==locationId))return bad();
 if(s.state==='COMPLETED'){
  const lines=array(x.lines,l=>completedLine(l,showCost,showMovement)),recordedPayments=showCost?array(x.recordedPayments,recordedPayment):undefined;
  if(!lines.length||lines.length>100||(showCost&&(lines.reduce((n,l)=>n+BigInt(l.payableMinor!),0n)!==BigInt(s.payableMinor!)||recordedPayments!.reduce((n,p)=>n+BigInt(p.amountMinor),0n)!==BigInt(s.paidMinor!))))return bad();
  return {...s,lines,...(recordedPayments?{recordedPayments}:{})};
 }
 if(x.taxState!=='CONFIG_REQUIRED'&&x.taxState!=='REVIEW_REQUIRED')return bad();const lines=array(x.lines,line).map(l=>{if(showCost)return l;const {unitCostMinor:_c,discountMinor:_d,...visible}=l;return visible;});return {...s,taxState:x.taxState,taxMessage:safeDisplayMessage(string(x.taxMessage),'Review the current purchase setup.'),...(Object.hasOwn(x,'supplierRegistrationDisplay')?{supplierRegistrationDisplay:gstin(x.supplierRegistrationDisplay)}:{}),...(Object.hasOwn(x,'placeOfSupplyCode')?{placeOfSupplyCode:x.placeOfSupplyCode===null?null:stateCode(x.placeOfSupplyCode)}:{}),lines,...(showCost&&Object.hasOwn(x,'proposedPayments')?{proposedPayments:array(x.proposedPayments,proposal)}:{})};
}
function historyLocation(v:unknown):PurchaseLocationOption{const x=record(v);return {id:uuid(x.id),name:string(x.name),active:boolean(x.active)};}
export const purchaseApi={
 async suppliers(locationId:string|undefined,search:string,cursor:string|null){return bounded(await read('/suppliers'+params({locationId,search,cursor,limit:25})),supplier);},
 async supplier(locationId:string|undefined,id:string){const x=supplier(await read('/suppliers/'+segment(id)+params({locationId})));if(x.id!==id)return bad();return x;},
 async supplierOptions(locationId:string,search:string,cursor:string|null){return bounded(await read('/suppliers/options'+params({locationId,search,cursor,limit:25})),supplierOption);},
 async legalOptions(locationId:string,action:string,invoiceDate:string){return legalOptions(await read('/purchases/legal-options'+params({locationId,action,invoiceDate})));},
 async products(locationId:string,action:string,search:string,cursor:string|null){return bounded(await read('/purchases/product-options'+params({locationId,action,search,cursor,limit:25})),product);},
 async list(locationId:string|undefined,invoiceSearch:string,cursor:string|null,from:string,to:string,state:string,supplierId:string|undefined,showCost:boolean){const p=bounded(await read('/purchases'+params({locationIds:locationId,invoiceSearch,cursor,from,to,state,supplierId,limit:25})),v=>purchaseSummary(v,showCost));if(locationId&&p.items.some(x=>x.locationId!==locationId))return bad();return p;},
 async detail(id:string,locationId:string|undefined,showCost:boolean,showMovement=false){return purchaseDocument(await read('/purchases/'+segment(id)),id,locationId,showCost,showMovement);},
 async history(id:string,cursor:string|null){return bounded(await read('/purchases/'+segment(id)+'/history'+params({cursor,limit:25})),auditSummary);},
 async historyLocations(search:string,cursor:string|null){return bounded(await read('/purchases/location-options'+params({search,cursor,limit:25})),historyLocation);},
 async historySuppliers(locationId:string|undefined,search:string,cursor:string|null){return bounded(await read('/purchases/supplier-options'+params({locationIds:locationId,search,cursor,limit:25})),supplierOption);},
 async createSupplier(body:SupplierCreate,csrf:string){return receipt(await write('/suppliers','POST',body,csrf));},
 async editSupplier(id:string,body:SupplierEdit,csrf:string){const r=receipt(await write('/suppliers/'+segment(id),'PATCH',body,csrf));if(r.resultRef!==id)return bad();return r;},
 async statusSupplier(id:string,body:SupplierStatus,csrf:string){const r=receipt(await write('/suppliers/'+segment(id)+'/status','POST',body,csrf));if(r.resultRef!==id)return bad();return r;},
 async create(body:PurchaseDraftCreate,csrf:string){return receipt(await write('/purchases','POST',body,csrf));},
 async edit(id:string,body:PurchaseDraftEdit,csrf:string){const r=receipt(await write('/purchases/'+segment(id),'PATCH',body,csrf));if(r.resultRef!==id)return bad();return r;},
 async quote(id:string,expectedVersion:string,csrf:string){return quoteResult(await write('/purchases/'+segment(id)+'/quote','POST',{expectedVersion},csrf),expectedVersion);},
 async complete(id:string,body:PurchaseCompletionRequest,csrf:string){const r=receipt(await write('/purchases/'+segment(id)+'/complete','POST',body,csrf));if(r.resultRef!==id)return bad();return r;},
 async operation(key:string,action:string){return receipt(await read('/purchases/operations/'+segment(key)+params({action})));},
};
