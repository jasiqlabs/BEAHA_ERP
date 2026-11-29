import type {EstimateQuoteInput,EstimateSaveInput,EstimateEditInput,EstimateConversionInput} from '@beaha/contracts';
import {read,write,params,segment} from '../identity/admin-api.ts';
import {parseCustomer,parseDiscountPage} from '../sales/pos-response.ts';
import {parseEstimateProducts,parseEstimateQuote,parseEstimatePage,parseEstimateDetail,parseEstimateConfirmed} from './estimate-response.ts';
import {RequestFault} from '../../shared/api.ts';
import {confirmed as confirmedSale} from '../sales/pos-api.ts';
import {PosResponseError} from '../sales/pos-response.ts';
export type EstimateAction='estimates.create'|'estimates.edit';
function confirmed(v:unknown){try{return parseEstimateConfirmed(v);}catch(e){if(e instanceof PosResponseError)throw new RequestFault(0,{code:'INVALID_RESPONSE',message:'The estimate result could not be confirmed. Check the original request.'});throw e;}}
export const estimateApi={
 list(q:{branchIds?:string;from?:string;to?:string;numberSearch?:string;customerId?:string;state?:'OPEN'|'CONVERTED';cursor?:string}){return read('/estimates'+params({...q,limit:25})).then(parseEstimatePage);},
 detail(id:string,purpose?:'conversion'){return read('/estimates/'+segment(id)+params({purpose})).then(v=>parseEstimateDetail(v,id,purpose));},
 products(action:EstimateAction,branchId:string,query:string,cursor?:string){return read('/estimates/products/search'+params({action,branchId,query,cursor,limit:25})).then(parseEstimateProducts);},
 customer(action:EstimateAction,branchId:string,mobile:string){return read('/estimates/customer-lookup'+params({action,branchId,mobile})).then(parseCustomer);},
 discounts(action:EstimateAction,branchId:string,application:'ITEM'|'BILL',skuIds:readonly string[],query:string,cursor?:string){return read('/estimates/discount-options'+params({action,branchId,application,skuIds:[...new Set(skuIds)].sort().join(','),query,cursor,limit:25})).then(parseDiscountPage);},
 quote(action:EstimateAction,input:EstimateQuoteInput,csrf:string){return write('/estimates/quote'+params({action}),'POST',input,csrf).then(v=>parseEstimateQuote(v,input.lines.map(l=>l.lineKey)));},
 create(input:EstimateSaveInput,csrf:string){return write('/estimates','POST',input,csrf).then(confirmed);},
 edit(id:string,input:EstimateEditInput,csrf:string){return write('/estimates/'+segment(id),'PATCH',input,csrf).then(v=>{const r=confirmed(v);if(r.resultRef!==id)throw new RequestFault(0,{code:'INVALID_RESPONSE',message:'The estimate result differs from the original request. Check its status.'});return r;});},
 async convert(id:string,body:EstimateConversionInput,csrf:string){const raw=await write('/estimates/'+segment(id)+'/convert','POST',body,csrf);let r:ReturnType<typeof confirmedSale>;try{r=confirmedSale(raw);}catch(e){if(e instanceof RequestFault&&e.status===404)throw new RequestFault(0,{code:'INVALID_RESPONSE',message:'The conversion result is uncertain. Check the original request.'});throw e;}const paid=body.currentSaleQuoteInput.payments.reduce((n,p)=>n+BigInt(p.amountMinor),0n);if(r.expectedFinanceMinor!==undefined||BigInt(r.paidMinor)!==paid||Boolean(r.deliveryOutcome)!==body.currentSaleQuoteInput.deliveryRequired)throw new RequestFault(0,{code:'INVALID_RESPONSE',message:'The conversion result differs from the reviewed sale. Check its status.'});return r;},
 async conversionOperation(key:string){const r=confirmedSale(await read('/estimates/operations/'+segment(key)+params({action:'estimates.convert'})));if(r.expectedFinanceMinor!==undefined)throw new RequestFault(0,{code:'INVALID_RESPONSE',message:'The original conversion result could not be confirmed.'});return r;},
 operation(key:string,action:string){return read('/estimates/operations/'+segment(key)+params({action})).then(confirmed);}
};
