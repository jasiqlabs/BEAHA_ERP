import type {PosQuoteInput} from '@beaha/contracts';
import {read,write,params} from '../identity/admin-api.ts';
import {parseLookup,parseProviderPage} from './finance-cashier-response.ts';
export type CashierLookupBody={providerId:string;doNumber:string;requestKey:string;quoteInput:PosQuoteInput;reviewedFingerprint:string};
/** Provisional client; no application route or POS registration. */
export const financeCashierApi={
 async providers(branchId:string,after:string|null){return parseProviderPage(await read('/finance-do/cashier/providers'+params({branchId,after})),after);},
 async lookup(body:CashierLookupBody,csrf:string,quoteExpiresAt:string){return parseLookup(await write('/finance-do/cashier/lookup','POST',body,csrf),body.doNumber,quoteExpiresAt);},
};
