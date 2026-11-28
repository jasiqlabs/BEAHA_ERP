import {createHash} from 'node:crypto';
import {parseSaleQuote,SalesInputError,saleQuantity} from './sales-quote-input.ts';
import type {SaleQuoteInput} from './sales-quote-input.ts';
import {reconcileSaleMoney} from './sales-money-reconcile.ts';
import type {VerifiedMoneyLine,RupeeTie} from './sales-money-reconcile.ts';
import {issueQuoteReview,reviewPayments} from './sales-quote-review.ts';
import type {QuoteReviewContext} from './sales-quote-review.ts';
import type {CommercialLine} from './sales-unconfigured-quote.ts';
import type {currentSaleSeries} from './sales-billing-policy.ts';
type Series=NonNullable<Awaited<ReturnType<typeof currentSaleSeries>>>;
export type VerifiedReviewFacts={series:Series;ownerFactsDigest:string;commercial:readonly CommercialLine[];money:readonly VerifiedMoneyLine[];tie:RupeeTie;payableMinor:string};
/** Internal assembly after real owners have resolved verified tax/series and
 * current eligibility. No route, default strategy or permission inference.
 * The owner digest must include actual customer, product/rate, tax/discount
 * revisions and stock/delivery eligibility. Never pass browser-supplied facts. */
export function prepareReviewedSale(actor:{actorId:string;roleId:string;canRecordPayment:boolean},raw:SaleQuoteInput,f:VerifiedReviewFacts){
 const input=parseSaleQuote(raw),s=f.series;
 const bad=()=>{throw new SalesInputError('quote','Review the current billing configuration and bill items.');};
 if(!s||s.branchId!==input.branchId||!/^[0-9a-f]{64}$/.test(f.ownerFactsDigest)||typeof actor.canRecordPayment!=='boolean'||!actor.actorId||!actor.roleId)return bad();
 if(f.commercial.length!==input.lines.length||f.money.length!==input.lines.length)return bad();
 const totals=reconcileSaleMoney(f.money,f.tie,f.payableMinor);
 if(s.classification!==totals.classification)return bad();
 const lines=input.lines.map((x,i)=>{
  const c=f.commercial[i]!,m=f.money[i]!;
  if(c.lineKey!==x.lineKey||m.lineKey!==x.lineKey||saleQuantity(c.qty)!==x.qty||c.serials.length!==x.serialUnitRefs.length||c.grossMinor!==m.grossMinor||c.itemDiscountMinor!==m.itemDiscountMinor||c.billDiscountMinor!==m.billDiscountMinor)return bad();
  const tax=BigInt(m.cgstMinor)+BigInt(m.sgstMinor)+BigInt(m.igstMinor);
  return {lineKey:x.lineKey,productLabel:c.productLabel,qty:x.qty,baseQty:c.baseQty,unitLabel:c.unitLabel,unitPriceMinor:c.unitPriceMinor,grossMinor:m.grossMinor,itemDiscountMinor:m.itemDiscountMinor,billDiscountMinor:m.billDiscountMinor,basis:m.basis,postTaxDiscountMinor:m.postTaxDiscountMinor,taxableMinor:m.taxableMinor,cgstMinor:m.cgstMinor,sgstMinor:m.sgstMinor,igstMinor:m.igstMinor,taxMinor:String(tax),lineTotalMinor:m.linePayableMinor,serials:c.serials.map(v=>({serialDisplay:v.serialDisplay,imeis:[...v.imeis]}))};
 });
 // Quote review permits no proposed allocation. Completion must separately
 // apply the verified unpaid policy and current complete/payment permissions.
 const payments=reviewPayments(totals.payableMinor,input.payments,actor.canRecordPayment,true);
 const seriesFacts=[s.branchId,s.registrationId,s.registrationVersion,s.financialYearKey,s.classification,s.seriesRef,s.seriesKey,s.prefix,s.seriesVersion,s.bindingVersion,s.documentPolicyRef,s.templateRevision];
 const factsDigest=createHash('sha256').update(JSON.stringify(['BE13_VERIFIED_QUOTE_V1',f.ownerFactsDigest,seriesFacts,f.tie,f.money.map(m=>[m.lineKey,m.basis,m.postTaxDiscountMinor]),lines,totals,payments])).digest('hex');
 const context:QuoteReviewContext={actorId:actor.actorId,roleId:actor.roleId,branchId:input.branchId,input,factsDigest};
 return {context,quote:{classification:totals.classification,lines,grossMinor:totals.grossMinor,discountMinor:totals.discountMinor,taxableMinor:totals.taxableMinor,cgstMinor:totals.cgstMinor,sgstMinor:totals.sgstMinor,igstMinor:totals.igstMinor,taxMinor:totals.taxMinor,roundingMinor:totals.roundingMinor,payableMinor:payments.payableMinor,paidMinor:payments.paidMinor,outstandingMinor:payments.outstandingMinor}};
}
export function signPreparedSale(prepared:ReturnType<typeof prepareReviewedSale>,now:number,key:Buffer){
 return {...prepared.quote,...issueQuoteReview(prepared.context,now,key)};
}
