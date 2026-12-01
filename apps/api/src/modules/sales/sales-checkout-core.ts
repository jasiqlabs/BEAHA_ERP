import {noteWorkspaceChange} from '../../platform/workspace-changes.ts';
import {createHash,randomUUID} from 'node:crypto';
import type {AuthorizedIdentity,Tx} from '../identity/public.ts';
import {denied,requireActions,requireAdminKeys,stale} from '../identity/public.ts';
import {saleCompletionLocation,saleQuoteLocation} from '../locations/public.ts';
import {customerSnapshot} from '../customers/public.ts';
import {prepareSalePriceLines} from '../products/public.ts';
import {quoteSaleDiscount,consumeSaleCoupon} from '../discounts/public.ts';
import type {DiscountSelection,QuoteResult} from '../discounts/public.ts';
import {reviewSaleStock,lockSaleStockForCompletion} from '../inventory/public.ts';
import {getBalance,debitForSale} from '../wallet/public.ts';
import {reviewSaleDelivery,prepareForSale,createForSale,saleDeliveryPreparationFacts} from '../delivery/public.ts';
import type {SaleDeliveryPreparation} from '../delivery/public.ts';
import {ApiFault} from '../../platform/http-fault.ts';
import {parseSaleQuote} from './sales-quote-input.ts';
import type {SaleQuoteInput} from './sales-quote-input.ts';
import {parseSaleCompletion} from './sales-completion-input.ts';
import {prepareReviewedSale,signPreparedSale} from './sales-reviewed-quote.ts';
import type {VerifiedReviewFacts} from './sales-reviewed-quote.ts';
import {matchesQuoteReview,reviewPayments,unpaidReviewIssue} from './sales-quote-review.ts';
import {lockSaleOperation,saleOperationStatus} from './sales-operation.ts';
import {lockSaleDocumentWriter} from './sales-document-store.ts';
import type {SaleFinanceAssembly,FinanceReceiptNumber} from './sales-document-store.ts';
import type {FinanceOperationSource,EstimateOperationSource} from './sales-operation-source.ts';
import {reconcileSaleMoney} from './sales-money-reconcile.ts';
import {SalePlaceRequired} from './sales-place-choice.ts';
import type {SalePlaceOption} from './sales-place-choice.ts';
import {unconfiguredQuote} from './sales-unconfigured-quote.ts';
import type {RupeeTie,VerifiedMoneyLine} from './sales-money-reconcile.ts';
type Env=Readonly<Record<string,string|undefined>>;
type Seller=Awaited<ReturnType<typeof saleQuoteLocation>>;
type Priced=NonNullable<Awaited<ReturnType<typeof prepareSalePriceLines>>>;
type Discount=Extract<QuoteResult,{status:'OK'}>;
type Snapshot=Readonly<Record<string,unknown>>;
type LegalAmounts={money:readonly VerifiedMoneyLine[];tie:RupeeTie;payableMinor:string;lineTaxSnapshots:readonly Snapshot[];policySnapshot:Snapshot};
/** Internal protected strategy boundary from approved D04 design. NOT an HTTP
 * input, public facade, default strategy or tax authority. Current product has
 * no verified deployed strategy. Only an actual reviewed protected policy
 * resolver may compose this core; no mock or guessed implementation is wired. */
export type VerifiedSalePolicy={
 series:VerifiedReviewFacts['series'];factsDigest:string;allowUnpaid:boolean;placeOfSupplyCode:string;placeOptions:readonly SalePlaceOption[];
 calculate(priced:Priced,discount:Discount):LegalAmounts;
 format(counter:string,payments:SaleQuoteInput['payments'],includeFinance?:boolean):{invoiceDisplay:string;receipts:readonly {display:string;templateRevision:string}[];financeReceipt?:FinanceReceiptNumber};
};
export type ResolveVerifiedSalePolicy=(tx:Tx,a:AuthorizedIdentity,seller:Seller,input:SaleQuoteInput,priced:Priced,businessDate:string)=>Promise<VerifiedSalePolicy|null>;
const missing=()=>new ApiFault(409,{code:'CONFIG_REQUIRED',message:'Complete the verified tax, legal registration and document setup before final billing.'});
const reviewAgain=()=>new ApiFault(409,{code:'SALE_REVIEW_REQUIRED',message:'The bill details have changed or the review expired. Review the current bill before completing.'});
function selection(x:SaleQuoteInput):DiscountSelection{return {lines:x.lines.map(l=>({lineKey:l.lineKey,skuId:l.skuId,unitId:l.unitId,qty:l.qty,selectedItemRuleRef:l.itemRuleRef,requestedUnitPriceMinor:l.requestedUnitPriceMinor})),selectedBillRuleRef:x.billRuleRef,couponCode:x.couponCode};}
function required(a:AuthorizedIdentity,x:SaleQuoteInput,complete:boolean){
 requireActions(a,'sales.pos.view','sales.pos.quote','products.pricing.view','customers.lookup');
 if(complete)requireActions(a,'sales.pos.complete');
 if(x.payments.length)requireActions(a,'sales.pos.payment_record');
}
/** The later finance owner supplies this only inside the current authorized sales transaction. */
export type FinanceSaleParticipant={source:FinanceOperationSource;lock:(tx:Tx,a:AuthorizedIdentity,input:SaleQuoteInput,fingerprint:string)=>Promise<{evaluate:(payableMinor:string,proposedMinor:string)=>SaleFinanceAssembly}>};
type Completion={saleRef:string;requestKey:string;env:Env;finance?:Awaited<ReturnType<FinanceSaleParticipant['lock']>>};
/** Reuses real owner APIs in canonical order. A completion may write coupon and
 * wallet within this Tx before the final stock review check; ANY failure MUST
 * propagate to the outer transaction, rolling back every participant. */
async function prepare(tx:Tx,a:AuthorizedIdentity,x:SaleQuoteInput,seller:Seller,resolveLegal:ResolveVerifiedSalePolicy,completion?:Completion){
 if(!seller.active||seller.id!==x.branchId)throw denied();
 const customer=await customerSnapshot(a,x.branchId,x.customerId,tx,completion?'sales.pos.complete':'sales.pos.quote');
 const priced=await prepareSalePriceLines(a,x.branchId,x.lines,tx);
 if(!priced)throw new ApiFault(409,{code:'PRICE_CONFIG_REQUIRED',message:'Complete the selling price setup for the selected items.'});
 const date=await tx.raw("SELECT to_char(clock_timestamp() AT TIME ZONE 'Asia/Kolkata','YYYY-MM-DD') AS business_date");
 const businessDate=String(date.rows[0].business_date);
 let legal:VerifiedSalePolicy|null=null,placeRequired:SalePlaceRequired|undefined;
 if(seller.registration){try{legal=await resolveLegal(tx,a,seller,x,priced,businessDate);}catch(e){if(e instanceof SalePlaceRequired&&!completion)placeRequired=e;else if(e instanceof SalePlaceRequired)throw new ApiFault(422,{code:'PLACE_OF_SUPPLY_REQUIRED',field:'placeOfSupplyCode',message:e.message});else throw e;}}
 if(legal&&(!seller.registration||typeof legal.allowUnpaid!=='boolean'||!legal.series||legal.series.branchId!==x.branchId||legal.series.registrationId!==seller.registration.id||legal.series.registrationVersion!==seller.registration.version||!/^[0-9a-f]{64}$/.test(legal.factsDigest)))throw missing();
 if(completion&&!legal)throw missing();
 let delivery:SaleDeliveryPreparation|undefined,deliveryFacts:{typeName:string;typeVersion:string}|undefined;
 if(x.deliveryRequired&&x.deliveryDetails){
  const d=x.deliveryDetails;
  if(completion){delivery=await prepareForSale({actor:a,saleRef:completion.saleRef,branchId:x.branchId,customerSnapshot:customer,address:d.address,deliveryDate:d.date,typeId:d.typeId,instructions:d.instructions,photoStageId:d.photoStageId,requestKey:completion.requestKey},tx,completion.env);deliveryFacts=saleDeliveryPreparationFacts(delivery,tx);}
  else deliveryFacts=await reviewSaleDelivery(tx,a,x.branchId,d);
 }
 const selected=selection(x),discount=await quoteSaleDiscount(a,x.branchId,selected,tx,Boolean(completion));
 if(discount.status!=='OK')throw new ApiFault(discount.status==='DENIED'?403:409,{code:'DISCOUNT_'+discount.status,message:discount.message});
 const amounts=legal?legal.calculate(priced,discount):null;
 if(amounts&&(amounts.money.length!==x.lines.length||amounts.lineTaxSnapshots.length!==x.lines.length))throw missing();
 const totals=amounts?reconcileSaleMoney(amounts.money,amounts.tie,amounts.payableMinor):null;
 if(totals&&totals.classification!==legal?.series.classification)throw missing();
 const payments=totals&&legal?reviewPayments(totals.payableMinor,x.payments,a.actions.includes('sales.pos.payment_record'),completion&&!completion.finance?legal.allowUnpaid:true):null;
 const finance=completion?.finance&&totals&&payments?completion.finance.evaluate(totals.payableMinor,payments.paidMinor):undefined;
 if(finance&&legal&&payments&&payments.paidMinor==='0'&&!legal.allowUnpaid&&BigInt(finance.expectedFinanceMinor)<BigInt(totals!.payableMinor))throw new ApiFault(422,{code:'PAYMENT_REQUIRED',message:'Record the required customer down payment before completing.'});
 const walletDebitMinor=payments?.walletDebitMinor??x.payments.find(p=>p.mode==='WALLET')?.amountMinor??'0';
 if(completion&&x.couponCode!==undefined){
  if(!discount.couponRef||!discount.couponRuleRevision)throw reviewAgain();
  await consumeSaleCoupon(a,x.branchId,{saleRef:completion.saleRef,requestKey:completion.requestKey,couponRef:discount.couponRef,ruleRevision:discount.couponRuleRevision,discountMinor:discount.couponDiscountMinor,selection:{...selected,couponCode:x.couponCode,expectedFingerprint:discount.revisionFingerprint}},tx);
 }
 if(walletDebitMinor!=='0'){
  if(completion)await debitForSale({actor:a,branchId:x.branchId,customerId:x.customerId,saleRef:completion.saleRef,requestKey:completion.requestKey,amountMinor:walletDebitMinor},tx,completion.env);
  else {const balance=await getBalance(a,x.branchId,x.customerId,tx);if(BigInt(walletDebitMinor)>BigInt(balance.balanceMinor))throw new ApiFault(409,{code:'INSUFFICIENT_WALLET',field:'payments',message:'The customer wallet balance is insufficient. Review the payment.'});}
 }
 const locked=completion?await lockSaleStockForCompletion(tx,a,x.branchId,x.lines):undefined;
 const stock=locked?locked.facts:await reviewSaleStock(tx,a,x.branchId,x.lines);
 const byUnit=new Map(stock.units.map(u=>[u.unitRef,u])),byLine=new Map(discount.lines.map(l=>[l.lineKey,l]));
 const commercial=x.lines.map((l,i)=>{
  const p=priced[i]!,v=byLine.get(l.lineKey);if(!v)throw reviewAgain();
  return {lineKey:l.lineKey,productLabel:p.skuName,qty:l.qty,unitLabel:p.unitLabel,baseQty:p.baseQty,unitPriceMinor:p.unitPriceMinor,grossMinor:v.grossMinor,itemDiscountMinor:v.itemDiscountMinor,billDiscountMinor:v.billDiscountMinor,netInclusiveMinor:v.netInclusiveMinor,serials:l.serialUnitRefs.map(ref=>{const u=byUnit.get(ref);if(!u)throw reviewAgain();return {serialDisplay:u.serialDisplay,imeis:u.imeis};})};
 });
 if(!legal||!amounts||!seller.registration){const preview=unconfiguredQuote(commercial,discount,seller.registration!==null);return {kind:'UNCONFIGURED' as const,preview:placeRequired?{...preview,status:'PLACE_REQUIRED' as const,message:placeRequired.message,placeOptions:placeRequired.options}:preview};}
 const ownerFactsDigest=createHash('sha256').update(JSON.stringify(['BE13_OWNER_REVIEW_V1',seller.id,seller.registration.id,seller.registration.version,customer.id,customer.version,businessDate,priced.map(p=>[p.skuId,p.skuVersion,p.familyVersion,p.numerator,p.denominator,p.baseQty,p.priceVersion,p.taxClassId]),discount.revisionFingerprint,legal.factsDigest,deliveryFacts??null,stock.balances.map(b=>b.skuId),stock.units.map(u=>[u.unitRef,u.skuId,u.version])])).digest('hex');
 const prepared=prepareReviewedSale({actorId:a.user.id,roleId:a.role.id,canRecordPayment:a.actions.includes('sales.pos.payment_record')},x,{series:legal.series,ownerFactsDigest,commercial,money:amounts.money,tie:amounts.tie,payableMinor:amounts.payableMinor});
 return {kind:'VERIFIED' as const,customer,priced,discount,legal,amounts,businessDate,prepared,locked,delivery,commercial,finance};
}
/** Read-only quote; unresolved legal configuration returns a commercial preview, never a token. */
export async function reviewWithVerifiedPolicy(tx:Tx,a:AuthorizedIdentity,input:SaleQuoteInput,env:Env,resolveLegal:ResolveVerifiedSalePolicy){
 const x=parseSaleQuote(input);required(a,x,false);
 const seller=await saleQuoteLocation(tx,a,x.branchId),p=await prepare(tx,a,x,seller,resolveLegal);
 if(p.kind==='UNCONFIGURED')return p.preview;
 const signed=signPreparedSale(p.prepared,Date.now(),requireAdminKeys(env).operation),issue=unpaidReviewIssue(signed.payableMinor,signed.paidMinor,p.legal.allowUnpaid);
 return {status:'REVIEWED' as const,...signed,issues:issue?[issue]:[],allowedActions:!issue&&a.actions.includes('sales.pos.complete')?['sales.pos.complete']:[],placeOfSupplyCode:p.legal.placeOfSupplyCode,placeOptions:p.legal.placeOptions};
}
/** Purpose-bound receiving seam for finance lookup. No reservation, payment,
 * posting or new quote token. Recalculate the actual current ordinary quote
 * and validate its existing signature before exposing minimal owner facts. */
export async function verifyReviewedSaleForFinance(tx:Tx,a:AuthorizedIdentity,raw:unknown,fingerprint:unknown,env:Env,resolveLegal:ResolveVerifiedSalePolicy){
 if(typeof fingerprint!=='string'||!/^v1\.[1-9][0-9]{0,15}\.[0-9a-f]{64}$/.test(fingerprint))return null;
 const expiresAt=Number(fingerprint.split('.')[1]),now=Date.now();
 if(!Number.isSafeInteger(expiresAt)||expiresAt<=now||expiresAt-now>300000)return null;
 const x=parseSaleQuote(raw);required(a,x,false);requireActions(a,'sales.pos.payment_record');
 const seller=await saleQuoteLocation(tx,a,x.branchId),p=await prepare(tx,a,x,seller,resolveLegal);
 if(p.kind!=='VERIFIED'||!matchesQuoteReview(fingerprint,p.prepared.context,Date.now(),requireAdminKeys(env).operation))return null;
 return {branchId:x.branchId,customerId:x.customerId,expiresAt,quoteDigest:createHash('sha256').update(fingerprint).digest('hex'),payableMinor:p.prepared.quote.payableMinor,proposedOrdinaryMinor:p.prepared.quote.paidMinor,identityFacts:{customerMobile:p.customer.mobile,serializedDevices:p.commercial.flatMap(l=>l.serials.map(u=>[...u.imeis]))}};
}

/** Internal ordinary sale transaction composition. The actual authenticated
 * owner MUST own the outer Tx and never catch a rejected participant inside it.
 * The authenticated completion service supplies the actual protected resolver;
 * no bill can post without verified effective configuration. */
export async function completeWithVerifiedPolicy(tx:Tx,a:AuthorizedIdentity,raw:unknown,env:Env,resolveLegal:ResolveVerifiedSalePolicy,participant?:FinanceSaleParticipant,estimateSource?:EstimateOperationSource){
 const command=parseSaleCompletion(raw),x=command.quoteInput;required(a,x,true);
 if(estimateSource){requireActions(a,'estimates.view','estimates.convert');if(participant)throw denied();}
 const key=requireAdminKeys(env).operation;
 const seller=await saleCompletionLocation(tx,a,x.branchId,true);
 const operation=await lockSaleOperation(tx,a,x,command.requestKey,key,estimateSource??participant?.source);
 if(operation.kind==='REPLAY'){if(estimateSource)throw stale();return operation.result;}
 // Replays remain valid after expiry; a new logical attempt must not acquire
 // later owner locks for an already expired or implausibly future review.
 const now=Date.now(),expires=Number(command.reviewedFingerprint.split('.')[1]);
 if(!Number.isSafeInteger(expires)||expires<=now||expires-now>300000)throw reviewAgain();
 const finance=participant?await participant.lock(tx,a,x,command.reviewedFingerprint):undefined;
 const saleRef=randomUUID(),p=await prepare(tx,a,x,seller,resolveLegal,{saleRef,requestKey:command.requestKey,env,finance});
 if(p.kind!=='VERIFIED')throw missing();
 if(!matchesQuoteReview(command.reviewedFingerprint,p.prepared.context,Date.now(),key))throw reviewAgain();
 if(!p.locked||!seller.registration)throw stale();
 const lineRefs=x.lines.map(()=>randomUUID());
 await p.locked.post(saleRef,lineRefs,key);
 const writer=await lockSaleDocumentWriter(tx,a,p.legal.series);
 const documents=p.legal.format(writer.counter,x.payments,Boolean(p.finance));
 if(p.finance&&!documents.financeReceipt)throw missing();
 await writer.write({saleId:saleRef,requestKey:command.requestKey,input:x,businessDate:p.businessDate,customer:p.customer,registration:{...seller.registration,branchName:seller.name},policy:{...p.amounts.policySnapshot,operatorName:a.user.display_name,deliveryAddress:x.deliveryRequired?x.deliveryDetails?.address??null:null},money:p.amounts.money,tie:p.amounts.tie,payableMinor:p.amounts.payableMinor,allowUnpaid:p.legal.allowUnpaid||Boolean(p.finance&&p.finance.expectedFinanceMinor===p.amounts.payableMinor),invoiceDisplay:documents.invoiceDisplay,receipts:documents.receipts,lines:p.priced.map((v,i)=>({id:lineRefs[i]!,lineKey:x.lines[i]!.lineKey,baseQty:v.baseQty,numerator:v.numerator,denominator:v.denominator,unitPriceMinor:v.unitPriceMinor,product:{name:v.skuName,itemCode:v.itemCode,hsn:v.hsn,unitLabel:v.unitLabel,kind:v.kind,serialized:v.serialized,skuVersion:v.skuVersion,familyVersion:v.familyVersion,serials:p.commercial[i]!.serials},rate:{version:v.priceVersion,unitPriceMinor:v.unitPriceMinor},tax:p.amounts.lineTaxSnapshots[i]!,discount:{revisionFingerprint:p.discount.revisionFingerprint,itemRuleRef:x.lines[i]!.itemRuleRef??null,billRuleRef:x.billRuleRef??null,couponRef:p.discount.couponRef,couponRuleRevision:p.discount.couponRuleRevision}}))},key,p.finance?{...p.finance,receipt:documents.financeReceipt}:undefined,estimateSource);
 if(p.delivery)await createForSale(p.delivery,tx);
 const result=await saleOperationStatus(tx,a,command.requestKey);
 if(result.state!=='CONFIRMED'||(x.deliveryRequired&&result.deliveryOutcome!=='CONFIRMED'))throw stale();
 noteWorkspaceChange(tx,x.branchId,'sale');if(p.priced.some(v=>v.kind==='GOODS'))noteWorkspaceChange(tx,x.branchId,'stock');
 // Caller exposes result only after the enclosing identity-authorized Tx commits.
 return result;
}
