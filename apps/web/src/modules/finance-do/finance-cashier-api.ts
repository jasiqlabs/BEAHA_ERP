import type {PosQuoteInput,FinanceSaleCompletionInput} from '@beaha/contracts';
import {read,write,params} from '../identity/admin-api.ts';
import {confirmed} from '../sales/pos-api.ts';
import {RequestFault} from '../../shared/api.ts';
import {parseLookup,parseProviderPage,parseFinanceReview} from './finance-cashier-response.ts';
import type {LookupEvidence} from './finance-cashier-response.ts';
export type CashierLookupBody={providerId:string;doNumber:string;requestKey:string;quoteInput:PosQuoteInput;reviewedFingerprint:string};
/** Finance owner client; reuse the shared sales confirmation parser and original operation recovery. */
export const financeCashierApi={
 async complete(body:FinanceSaleCompletionInput,csrf:string){const raw=await write('/finance-do/cashier/complete','POST',body,csrf);let result;try{result=confirmed(raw);}catch{throw new RequestFault(0,{code:'INVALID_RESPONSE',message:'The finance sale result is uncertain. Check the original request.'});}const paid=body.quoteInput.payments.reduce((n,p)=>n+BigInt(p.amountMinor),0n);if(result.expectedFinanceMinor===undefined||BigInt(result.paidMinor)!==paid||Boolean(result.deliveryOutcome)!==body.quoteInput.deliveryRequired)throw new RequestFault(0,{code:'INVALID_RESPONSE',message:'The finance sale result differs from the reviewed request. Check its status.'});return result;},
 async providers(branchId:string,after:string|null){return parseProviderPage(await read('/finance-do/cashier/providers'+params({branchId,after})),after);},
 async review(evidence:LookupEvidence,quoteInput:PosQuoteInput,reviewedFingerprint:string,csrf:string,payableMinor:string){const proposed=quoteInput.payments.reduce((total,p)=>total+BigInt(p.amountMinor),0n).toString();return parseFinanceReview(await write('/finance-do/cashier/review','POST',{evidenceId:evidence.evidenceId,quoteInput,reviewedFingerprint},csrf),evidence,payableMinor,proposed);},
 async lookup(body:CashierLookupBody,csrf:string,quoteExpiresAt:string){return parseLookup(await write('/finance-do/cashier/lookup','POST',body,csrf),body.doNumber,quoteExpiresAt);},
};
