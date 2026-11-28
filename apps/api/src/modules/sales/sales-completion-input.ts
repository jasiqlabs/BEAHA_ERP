import {parseSaleQuote,SalesInputError} from './sales-quote-input.ts';
import type {SaleQuoteInput} from './sales-quote-input.ts';
export type SaleCompletionInput={quoteInput:SaleQuoteInput;reviewedFingerprint:string;requestKey:string};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export function parseSaleCompletion(value:unknown):SaleCompletionInput{
 if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).length!==3||!Object.hasOwn(value,'quoteInput')||!Object.hasOwn(value,'reviewedFingerprint')||!Object.hasOwn(value,'requestKey'))throw new SalesInputError('request','Review the bill before completing.');
 const x=value as Record<string,unknown>;
 if(typeof x.requestKey!=='string'||!uuid.test(x.requestKey))throw new SalesInputError('requestKey','Review the original bill request before trying again.');
 if(typeof x.reviewedFingerprint!=='string'||!/^v1\.[1-9][0-9]{0,15}\.[0-9a-f]{64}$/.test(x.reviewedFingerprint))throw new SalesInputError('quote','Review the current bill again.');
 return {quoteInput:parseSaleQuote(x.quoteInput),reviewedFingerprint:x.reviewedFingerprint,requestKey:x.requestKey.toLowerCase()};
}
