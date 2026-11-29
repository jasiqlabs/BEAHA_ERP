import type {PosQuoteInput} from '@beaha/contracts';
import {read,write,params} from '../identity/admin-api.ts';
import {parseLookup,parseProviderPage,parseFinanceReview} from './finance-cashier-response.ts';
import type {LookupEvidence} from './finance-cashier-response.ts';
export type CashierLookupBody={providerId:string;doNumber:string;requestKey:string;quoteInput:PosQuoteInput;reviewedFingerprint:string};
/** Review-only client; never posts a sale or payment. */
export const financeCashierApi={
 async providers(branchId:string,after:string|null){return parseProviderPage(await read('/finance-do/cashier/providers'+params({branchId,after})),after);},
 async review(evidence:LookupEvidence,quoteInput:PosQuoteInput,reviewedFingerprint:string,csrf:string,payableMinor:string){const proposed=quoteInput.payments.reduce((total,p)=>total+BigInt(p.amountMinor),0n).toString();return parseFinanceReview(await write('/finance-do/cashier/review','POST',{evidenceId:evidence.evidenceId,quoteInput,reviewedFingerprint},csrf),evidence,payableMinor,proposed);},
 async lookup(body:CashierLookupBody,csrf:string,quoteExpiresAt:string){return parseLookup(await write('/finance-do/cashier/lookup','POST',body,csrf),body.doNumber,quoteExpiresAt);},
};
