import {invalid} from '../identity/public.ts';
import type {IdentityAuthService,AuthorizedIdentity,Tx} from '../identity/public.ts';
import {completeWithVerifiedPolicy} from './sales-checkout-core.ts';
import type {FinanceSaleParticipant} from './sales-checkout-core.ts';
import {canonicalSaleOperationSource} from './sales-operation-source.ts';
import type {EstimateOperationSource} from './sales-operation-source.ts';
import {resolveVerifiedSalePolicy} from './sales-verified-policy.ts';
import {saleOperationStatus} from './sales-operation.ts';
import {parseSaleCompletion} from './sales-completion-input.ts';
import {SalesInputError} from './sales-quote-input.ts';
import {SalesMoneyError} from './sales-money-reconcile.ts';
type Req={token:unknown;csrf?:unknown};
type Env=Readonly<Record<string,string|undefined>>;
/** Ordinary sale owner receiving seam for a caller already holding the current
 * authorization guard and its own approved source lock. No finance participant. */
export async function completeSale(actor:AuthorizedIdentity,raw:unknown,tx:Tx,env:Env=process.env,participant?:FinanceSaleParticipant){
 try{return await completeWithVerifiedPolicy(tx,actor,raw,env,resolveVerifiedSalePolicy,participant);}
 catch(e){if(e instanceof SalesInputError)throw invalid(e.field,e.message);if(e instanceof SalesMoneyError)throw invalid('billing',e.message);throw e;}
}
/** Estimate owner has locked and authorized its exact original branch/customer and revision.
 * Only a new sale may be assembled here; estimate owner handles replay and link in the same Tx. */
export async function completeEstimateSale(actor:AuthorizedIdentity,raw:unknown,source:EstimateOperationSource,tx:Tx,env:Env=process.env){
 const binding=canonicalSaleOperationSource(source);if(binding?.kind!=='ESTIMATE')throw invalid('estimate','Review the original estimate conversion.');
 try{return await completeWithVerifiedPolicy(tx,actor,raw,env,resolveVerifiedSalePolicy,undefined,binding);}
 catch(e){if(e instanceof SalesInputError)throw invalid(e.field,e.message);if(e instanceof SalesMoneyError)throw invalid('billing',e.message);throw e;}
}
export {saleOperationStatus as estimateSaleOperationStatus};
export function parseEstimateSaleCompletion(raw:unknown){try{return parseSaleCompletion(raw);}catch(e){if(e instanceof SalesInputError)throw invalid(e.field,e.message);throw e;}}
export class SalesCompletionService{
 private readonly auth:IdentityAuthService;private readonly env:Env;
 constructor(auth:IdentityAuthService,env:Env){this.auth=auth;this.env=env;}
 async complete(req:Req,raw:unknown){
  let command:ReturnType<typeof parseSaleCompletion>;
  try{command=parseSaleCompletion(raw);}catch(e){if(e instanceof SalesInputError)throw invalid(e.field,e.message);throw e;}
  // Authorization owns the outer transaction. No participant failure is caught
  // inside it and no success is exposed before commit.
  return this.auth.authorize(req.token,{actions:['sales.pos.view','sales.pos.quote','sales.pos.complete','products.pricing.view','customers.lookup'],mutation:true,csrf:req.csrf},(tx,a)=>completeSale(a,command,tx,this.env));
 }
 status(req:Req,key:unknown){return this.auth.authorize(req.token,{actions:['sales.pos.complete'],interactive:true},(tx,a)=>saleOperationStatus(tx,a,key));}
}
