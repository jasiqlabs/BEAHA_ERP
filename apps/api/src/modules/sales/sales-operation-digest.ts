import {changeDigest} from '../identity/public.ts';
import {parseSaleQuote} from './sales-quote-input.ts';
import type {SaleQuoteInput} from './sales-quote-input.ts';
import {saleOperationPayload} from './sales-operation-source.ts';
import type {SaleOperationSource} from './sales-operation-source.ts';
export const SALE_COMPLETE='sales.pos.complete';
/** Identical canonical logical payload for the original write and recovery. A
 * reissued review token must not change the identity of an already committed bill. */
export function saleOperationDigest(key:Buffer,input:SaleQuoteInput,requestKey:string,source?:SaleOperationSource){
 return changeDigest(key,SALE_COMPLETE,null,saleOperationPayload(parseSaleQuote(input),requestKey,source));
}
