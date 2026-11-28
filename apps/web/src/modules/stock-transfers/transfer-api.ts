import type {TransferLocationOption,TransferSummary,TransferDetail,TransferLineView,TransferReceipt,TransferCreateInput,TransferEditInput,TransferDispatchInput,TransferReceiveInput,AuditSummary,InventoryEligibleUnit,InventoryOutwardOption} from '@beaha/contracts';
import {record,string,boolean,array,bad,page,params,segment,read,write} from '../identity/admin-api.ts';
export const T={view:'stock_transfers.view',create:'stock_transfers.create',edit:'stock_transfers.edit',dispatch:'stock_transfers.dispatch',receive:'stock_transfers.receive',history:'stock_transfers.history'} as const;
type SelectAction=typeof T.create|typeof T.edit;
type LocationAction=SelectAction|typeof T.view;
const root='/stock-transfers';
export function ref(v:unknown){const s=string(v);if(!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(s))return bad();return s;}
function rev(v:unknown){const s=string(v);if(!/^[1-9][0-9]{0,18}$/.test(s)||BigInt(s)>9223372036854775807n)return bad();return s;}
function qty(v:unknown){const s=string(v);if(!/^(?:0|[1-9][0-9]{0,11})(?:\.[0-9]{1,6})?$/.test(s))return bad();return s;}
function date(v:unknown){const s=string(v);if(!Number.isFinite(Date.parse(s)))return bad();return s;}
function type(v:unknown):TransferLocationOption['type']{if(v!=='BRANCH'&&v!=='WAREHOUSE')return bad();return v;}
function state(v:unknown):TransferSummary['state']{if(v!=='DRAFT'&&v!=='IN_TRANSIT'&&v!=='RECEIVED')return bad();return v;}
function numberDisplay(v:unknown){const s=string(v);if(!/^STN-[1-9][0-9]{0,18}$/.test(s))return bad();return s;}
function unique<T>(rows:T[],key:(v:T)=>string,max:number){if(rows.length>max||new Set(rows.map(key)).size!==rows.length)return bad();return rows;}
function validCursor(v:string|null){return v===null||/^[A-Za-z0-9_-]{1,4096}$/.test(v);}
function exactReportFields(x:Record<string,unknown>,fields:readonly string[]){if(Object.keys(x).length!==fields.length||fields.some(k=>!Object.hasOwn(x,k)))return bad();}
function bounded<T>(v:unknown,parse:(v:unknown)=>T,key:(v:T)=>string){const p=page(v,parse);unique(p.items,key,25);if(!validCursor(p.nextCursor))return bad();return p;}
export function locationOption(v:unknown):TransferLocationOption{const x=record(v);return {id:ref(x.id),name:string(x.name),type:type(x.type)};}
export function transferSummary(v:unknown):TransferSummary{
 const x=record(v),s=state(x.state),sourceId=ref(x.sourceId),destinationId=ref(x.destinationId),sourceType=type(x.sourceType),destinationType=type(x.destinationType);
 const dispatchAt=x.dispatchAt===null?null:date(x.dispatchAt),receiveAt=x.receiveAt===null?null:date(x.receiveAt),createdAt=date(x.createdAt);
 if(sourceId===destinationId||sourceType==='WAREHOUSE'&&destinationType==='WAREHOUSE'||(s==='DRAFT'&&(dispatchAt||receiveAt))||(s==='IN_TRANSIT'&&(!dispatchAt||receiveAt))||(s==='RECEIVED'&&(!dispatchAt||!receiveAt))||(dispatchAt&&Date.parse(dispatchAt)<Date.parse(createdAt))||(receiveAt&&dispatchAt&&Date.parse(receiveAt)<Date.parse(dispatchAt)))return bad();
 const actions=array(x.allowedActions,string);
 if(!actions.includes(T.view))return bad();
 return {id:ref(x.id),numberDisplay:numberDisplay(x.numberDisplay),sourceId,sourceName:string(x.sourceName),sourceType,destinationId,destinationName:string(x.destinationName),destinationType,state:s,version:rev(x.version),createdAt,dispatchAt,receiveAt,allowedActions:actions.filter(a=>a===T.view||a===T.history||(s==='DRAFT'&&(a===T.edit||a===T.dispatch))||(s==='IN_TRANSIT'&&a===T.receive))};
}
function physical(v:unknown):InventoryEligibleUnit{const x=record(v),imeis=array(x.imeis,string);if(imeis.some(i=>!/^\d{15}$/.test(i))||new Set(imeis).size!==imeis.length)return bad();return {unitRef:ref(x.unitRef),serialDisplay:string(x.serialDisplay),imeis};}
export function scaled(v:string):bigint{const q=qty(v),[w,f='']=q.split('.');return BigInt(w)*1000000n+BigInt(f.padEnd(6,'0'));}
export function baseQuantity(value:string,numerator:string,denominator:string){try{const a=scaled(value)*BigInt(rev(numerator)),d=BigInt(rev(denominator));if(a<=0n||a%d!==0n)return null;const n=a/d;if(n>999999999999999999n)return null;return n;}catch{return null;}}
export function quantityText(n:bigint){const f=(n%1000000n).toString().padStart(6,'0').replace(/0+$/,'');return (n/1000000n).toString()+(f?'.'+f:'');}
function line(v:unknown):TransferLineView{
 const x=record(v),units=unique(array(x.units,physical),u=>u.unitRef,500),serialized=boolean(x.serialized),q=qty(x.qty),baseQty=qty(x.baseQty),numerator=rev(x.numerator),denominator=rev(x.denominator),base=baseQuantity(q,numerator,denominator);
 if(base===null||base!==scaled(baseQty)||(serialized?base!==BigInt(units.length)*1000000n:units.length!==0))return bad();
 return {lineId:ref(x.lineId),skuId:ref(x.skuId),unitId:ref(x.unitId),productName:string(x.productName),unitLabel:string(x.unitLabel),qty:q,baseQty,numerator,denominator,serialized,units};
}
export function transferDetail(v:unknown):TransferDetail{const x=record(v),s=transferSummary(x),lines=unique(array(x.lines,line),l=>l.lineId,100);if(!lines.length)return bad();unique(lines.flatMap(l=>l.units),u=>u.unitRef,500);return {...s,lines};}
function product(v:unknown):InventoryOutwardOption{const x=record(v),units=unique(array(x.units,v=>{const u=record(v);return {unitId:ref(u.unitId),name:string(u.name),numerator:rev(u.numerator),denominator:rev(u.denominator)};}),u=>u.unitId,5000);return {skuId:ref(x.skuId),productName:string(x.productName),serialized:boolean(x.serialized),availableQty:qty(x.availableQty),units};}
export function transferReceipt(v:unknown,action:string,target?:string):TransferReceipt{
 const x=record(v),resultRef=ref(x.resultRef),resultVersion=rev(x.resultVersion),currentVersion=rev(x.currentVersion),currentState=state(x.currentState),originalState=x.originalState;
 const expected=action===T.receive?'RECEIVED':action===T.dispatch?'IN_TRANSIT':action===T.create||action===T.edit?'DRAFT':null;
 if(!expected||x.state!=='CONFIRMED'||(target&&resultRef!==target)||originalState!==expected||BigInt(currentVersion)<BigInt(resultVersion)||(expected==='IN_TRANSIT'&&currentState==='DRAFT')||(expected==='RECEIVED'&&currentState!=='RECEIVED'))return bad();
 return {state:'CONFIRMED',resultRef,resultVersion,numberDisplay:numberDisplay(x.numberDisplay),originalState:expected,confirmedAt:date(x.confirmedAt),currentState,currentVersion};
}
export const transferApi={
 async list(filters:{locationIds?:string;state?:string;from?:string;to?:string;numberSearch?:string},cursor:string|null){return bounded(await read(root+params({...filters,cursor,limit:25})),transferSummary,v=>v.id);},
 async detail(id:string){const d=transferDetail(await read(root+'/'+segment(id)));if(d.id!==id)return bad();return d;},
 async locations(action:LocationAction,search:string,cursor:string|null,sourceId?:string){return bounded(await read(root+'/options'+params({action,search,cursor,sourceId,limit:25})),locationOption,v=>v.id);},
 async products(action:SelectAction,sourceId:string,destinationId:string,search:string,cursor:string|null){return bounded(await read(root+'/product-options'+params({action,sourceId,destinationId,search,cursor,limit:25})),product,v=>v.skuId);},
 async units(action:SelectAction,sourceId:string,destinationId:string,skuId:string,search:string,cursor:string|null){return bounded(await read(root+'/unit-options'+params({action,sourceId,destinationId,skuId,search,cursor,limit:25})),physical,v=>v.unitRef);},
 async create(body:TransferCreateInput,csrf:string){return transferReceipt(await write(root,'POST',body,csrf),T.create);},
 async edit(id:string,body:TransferEditInput,csrf:string){return transferReceipt(await write(root+'/'+segment(id),'PATCH',body,csrf),T.edit,id);},
 async dispatch(id:string,body:TransferDispatchInput,csrf:string){return transferReceipt(await write(root+'/'+segment(id)+'/dispatch','POST',body,csrf),T.dispatch,id);},
 async receive(id:string,body:TransferReceiveInput,csrf:string){return transferReceipt(await write(root+'/'+segment(id)+'/receive','POST',body,csrf),T.receive,id);},
 async history(id:string,cursor:string|null){const raw=record(await read(root+'/'+segment(id)+'/history'+params({cursor,limit:25})));exactReportFields(raw,['items','nextCursor']);const p=page(raw,v=>{const x=record(v);exactReportFields(x,['at','actorDisplay','actionLabel','summary']);const actionLabel=string(x.actionLabel);if(!['Draft created','Draft edited','Dispatched','Received'].includes(actionLabel))return bad();return {at:date(x.at),actorDisplay:string(x.actorDisplay),actionLabel,summary:string(x.summary)} satisfies AuditSummary;});if(p.items.length>25||!validCursor(p.nextCursor))return bad();return p;},
 async operation(key:string,action:string,target?:string){return transferReceipt(await read(root+'/operations/'+segment(key)+params({action})),action,target);},
};

/** Only resolve against this already-authorized line, never search unrelated inventory. */
export function receiptScan(units:readonly InventoryEligibleUnit[],input:string){
 const q=input.trim().toLowerCase();if(!q||[...q].length>120||/[\u0000-\u001f\u007f]/u.test(q))return null;
 const matches=units.filter(u=>[u.serialDisplay,...u.imeis].some(s=>s.trim().toLowerCase()===q));return matches.length===1?{unit:matches[0]!,identifier:q}:null;
}
