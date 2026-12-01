import type {PosQuoteInput,SaleCompletionInput,SaleConfirmed} from '@beaha/contracts';
import {read,write,params,segment} from '../identity/admin-api.ts';
import {parseSearch,parseCustomer,parseQuote,parseDiscountPage,PosResponseError,parseSaleOperation} from './pos-response.ts';
import {RequestFault,safeDisplayMessage} from '../../shared/api.ts';
import {notice} from '../identity/AdminShared.tsx';
export {validMobile} from '../customers/customer-api.ts';
export function posError(e:unknown,onUnauthorized:()=>void){if(e instanceof PosResponseError)return safeDisplayMessage(e.message);const n=notice(e);if(n.status===401)onUnauthorized();return n.message+(n.supportRef?' Support reference: '+n.supportRef:'');}
export function confirmed(v:unknown):SaleConfirmed{try{const result=parseSaleOperation(v);if(result.state==='CONFIRMED')return result;throw new RequestFault(404,{code:'SALE_NOT_CONFIRMED',message:'The sale is not confirmed yet. Check again or retry the same request.'});}catch(e){if(e instanceof PosResponseError)throw new RequestFault(0,{code:'INVALID_RESPONSE',message:'The sale result could not be confirmed. Check the original request.'});throw e;}}
export const posApi={
 async complete(body:SaleCompletionInput,csrf:string){const raw=await write('/sales/complete','POST',body,csrf);let result:SaleConfirmed;try{result=confirmed(raw);}catch(e){if(e instanceof RequestFault&&e.status===404)throw new RequestFault(0,{code:'INVALID_RESPONSE',message:'The completion result is uncertain. Check the original request.'});throw e;}const paid=body.quoteInput.payments.reduce((n,p)=>n+BigInt(p.amountMinor),0n);if(result.expectedFinanceMinor!==undefined||BigInt(result.paidMinor)!==paid||Boolean(result.deliveryOutcome)!==body.quoteInput.deliveryRequired)throw new RequestFault(0,{code:'INVALID_RESPONSE',message:'The sale result differs from the reviewed request. Check its status.'});return result;},
 async operation(key:string){return confirmed(await read('/sales/operations/'+segment(key)+params({action:'sales.pos.complete'})));},
 search(branchId:string,query:string,categoryId?:string,cursor?:string){return read('/pos/products/search'+params({branchId,query,categoryId,cursor,limit:25})).then(parseSearch);},
 discounts(branchId:string,application:'ITEM'|'BILL',skuIds:readonly string[],query:string,cursor?:string){return read('/pos/discount-options'+params({branchId,application,skuIds:[...new Set(skuIds)].sort().join(','),query,cursor,limit:25})).then(parseDiscountPage);},
 customer(branchId:string,mobile:string){return read('/pos/customer-lookup'+params({branchId,mobile})).then(parseCustomer);},
 review(body:PosQuoteInput,csrf:string){return write('/pos/quote','POST',body,csrf).then(v=>parseQuote(v,body.lines.map(l=>l.lineKey)));},
};
