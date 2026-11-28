import type {PosQuoteInput} from '@beaha/contracts';
import {read,write,params} from '../identity/admin-api.ts';
import {parseSearch,parseCustomer,parsePreview,parseDiscountPage,PosResponseError} from './pos-response.ts';
import {notice} from '../identity/AdminShared.tsx';
export {validMobile} from '../customers/customer-api.ts';
export function posError(e:unknown,onUnauthorized:()=>void){if(e instanceof PosResponseError)return e.message;const n=notice(e);if(n.status===401)onUnauthorized();return n.message;}
export const posApi={
 search(branchId:string,query:string,categoryId?:string,cursor?:string){return read('/pos/products/search'+params({branchId,query,categoryId,cursor,limit:25})).then(parseSearch);},
 discounts(branchId:string,application:'ITEM'|'BILL',skuIds:readonly string[],query:string,cursor?:string){return read('/pos/discount-options'+params({branchId,application,skuIds:[...new Set(skuIds)].sort().join(','),query,cursor,limit:25})).then(parseDiscountPage);},
 customer(branchId:string,mobile:string){return read('/pos/customer-lookup'+params({branchId,mobile})).then(parseCustomer);},
 review(body:PosQuoteInput,csrf:string){return write('/pos/quote','POST',body,csrf).then(v=>parsePreview(v,body.lines.map(l=>l.lineKey)));},
};
