import {invalid} from '../identity/public.ts';
import type {IdentityAuthService,AuthorizedIdentity,Tx} from '../identity/public.ts';
import {parseSaleQuote,SalesInputError} from './sales-quote-input.ts';
import {SalesMoneyError} from './sales-money-reconcile.ts';
import {reviewWithVerifiedPolicy,verifyReviewedSaleForFinance} from './sales-checkout-core.ts';
import {resolveVerifiedSalePolicy} from './sales-verified-policy.ts';
/** Authenticated quote, never a reservation or a posted invoice. The same
 * canonical preparation is used by the transaction core. */
export class SalesQuoteService{
 private readonly auth:IdentityAuthService;
 private readonly env:Readonly<Record<string,string|undefined>>;
 constructor(auth:IdentityAuthService,env:Readonly<Record<string,string|undefined>>=process.env){this.auth=auth;this.env=env;}
 async quote(req:{token:unknown;csrf?:unknown},body:unknown){
  try{
   const x=parseSaleQuote(body);
   return await this.auth.authorize(req.token,{actions:['sales.pos.view','sales.pos.quote','products.pricing.view','customers.lookup'],mutation:true,csrf:req.csrf},async(tx,a)=>reviewWithVerifiedPolicy(tx,a,x,this.env,resolveVerifiedSalePolicy));
  }catch(e){if(e instanceof SalesInputError)throw invalid(e.field,e.message);if(e instanceof SalesMoneyError)throw invalid('quote',e.message);throw e;}
 }
}

/** Receiving owner contract: verified ordinary quote facts only, never sale posting. */
export async function verifyFinanceSaleQuote(tx:Tx,a:AuthorizedIdentity,input:unknown,fingerprint:unknown,env:Readonly<Record<string,string|undefined>>){
 try{return await verifyReviewedSaleForFinance(tx,a,input,fingerprint,env,resolveVerifiedSalePolicy);}
 catch(e){if(e instanceof SalesInputError)throw invalid(e.field,e.message);if(e instanceof SalesMoneyError)throw invalid('quote',e.message);throw e;}
}
