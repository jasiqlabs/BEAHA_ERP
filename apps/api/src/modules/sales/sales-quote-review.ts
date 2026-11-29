import {createHmac,timingSafeEqual} from 'node:crypto';
import {parseSaleQuote,saleMinor,SalesInputError} from './sales-quote-input.ts';
import type {SaleQuoteInput,SalePaymentInput} from './sales-quote-input.ts';
const TTL=300_000;
/** The caller must supply current authorized identity, branch, canonical server-owned
 * pricing/config/eligibility snapshot digest and recalculated totals. No counter value.
 * This token is review evidence only; never posting or authorization authority. */
export type QuoteReviewContext={actorId:string;roleId:string;branchId:string;input:SaleQuoteInput;factsDigest:string};
function validContext(c:QuoteReviewContext){return c.branchId===c.input.branchId&&/^[0-9a-f]{64}$/.test(c.factsDigest);}
function signature(c:QuoteReviewContext,expires:number,key:Buffer){
 if(key.length<32||!validContext(c))throw new SalesInputError('quote','Review the current bill again.');
 return createHmac('sha256',key).update(JSON.stringify(['BE13_REVIEW_V1',c.actorId,c.roleId,c.branchId,parseSaleQuote(c.input),c.factsDigest,expires])).digest();
}
export function issueQuoteReview(c:QuoteReviewContext,now:number,key:Buffer){
 if(!Number.isSafeInteger(now)||now<0||now>8_640_000_000_000_000-TTL)throw new SalesInputError('quote','Review the current bill again.');
 const expires=now+TTL;return {fingerprint:`v1.${expires}.${signature(c,expires,key).toString('hex')}`,expiresAt:new Date(expires).toISOString()};
}
export function matchesQuoteReview(token:unknown,c:QuoteReviewContext,now:number,key:Buffer):boolean{
 if(typeof token!=='string'||!Number.isSafeInteger(now)||now<0)return false;
 const m=/^v1\.([1-9][0-9]{0,15})\.([0-9a-f]{64})$/.exec(token);if(!m)return false;
 const expires=Number(m[1]);if(!Number.isSafeInteger(expires)||expires<=now||expires-now>TTL)return false;
 try{return timingSafeEqual(Buffer.from(m[2]!, 'hex'),signature(c,expires,key));}catch{return false;}
}
/** All amounts in exact minor units; an unpaid bill still needs explicit verified policy. */
export function reviewPayments(payableMinor:string,payments:readonly SalePaymentInput[],canRecord:boolean,allowUnpaid:boolean){
 const payable=BigInt(saleMinor(payableMinor,'payableMinor'));let paid=0n,wallet=0n;
 if(payments.length>20)throw new SalesInputError('payments','Enter up to 20 payment allocations.');
 for(const p of payments){if(!['CASH','UPI','CARD','WALLET'].includes(p.mode))throw new SalesInputError('payments','Choose an available payment method.');const n=BigInt(saleMinor(p.amountMinor,'amountMinor',true));paid+=n;if(p.mode==='WALLET')wallet+=n;}
 if(paid>0n&&!canRecord)throw new SalesInputError('payments','Payment recording permission is required.');
 if(paid>payable)throw new SalesInputError('payments','Recorded payments cannot exceed the bill total.');
 if(paid===0n&&payable>0n&&!allowUnpaid)throw new SalesInputError('payments','Review the required payment before continuing.');
 return {payableMinor:String(payable),paidMinor:String(paid),outstandingMinor:String(payable-paid),walletDebitMinor:String(wallet)};
}

/** A payable quote is still readable before payment is entered, but must not advertise completion when verified policy forbids an entirely unpaid bill. */
export function unpaidReviewIssue(payableMinor:string,paidMinor:string,allowUnpaid:boolean){return !allowUnpaid&&BigInt(saleMinor(payableMinor,'payableMinor'))>0n&&saleMinor(paidMinor,'paidMinor')==='0'?'Record a payment before completing this bill.':null;}
