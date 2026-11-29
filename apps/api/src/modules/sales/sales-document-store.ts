import {randomUUID} from 'node:crypto';
import type {AuthorizedIdentity,Tx} from '../identity/public.ts';
import {id,invalid,denied,requireActions,stale} from '../identity/public.ts';
import {resolveScope} from '../locations/public.ts';
import {currentSaleSeries} from './sales-billing-policy.ts';
import {parseSaleQuote,saleMinor,saleQuantity} from './sales-quote-input.ts';
import type {SaleQuoteInput} from './sales-quote-input.ts';
import {reconcileSaleMoney} from './sales-money-reconcile.ts';
import type {VerifiedMoneyLine,RupeeTie} from './sales-money-reconcile.ts';
import {reviewPayments} from './sales-quote-review.ts';
import {saleOperationDigest} from './sales-operation-digest.ts';
import {canonicalSaleOperationSource} from './sales-operation-source.ts';
import type {FinanceOperationSource,EstimateOperationSource} from './sales-operation-source.ts';
type Series=NonNullable<Awaited<ReturnType<typeof currentSaleSeries>>>;
type Snapshot=Readonly<Record<string,unknown>>;
export type SaleStorageLine={id:string;lineKey:string;baseQty:string;numerator:string;denominator:string;unitPriceMinor:string;product:Snapshot;rate:Snapshot;tax:Snapshot;discount:Snapshot};
type Receipt={display:string;templateRevision:string};
/** Internal receiving seam, no HTTP or active caller. Finance owner must hold
 * source locks and revalidate signed quote; deferred DB guards require its link. */
export type FinanceReceiptNumber={display:string;templateRevision:string};
export type SaleFinanceAssembly={source:FinanceOperationSource;expectedFinanceMinor:string;assemble:(saleId:string,tx:Tx)=>Promise<void>;receipt?:FinanceReceiptNumber};
export type SaleStorageInput={saleId:string;requestKey:string;input:SaleQuoteInput;businessDate:string;customer:Snapshot;registration:Snapshot;policy:Snapshot;money:readonly VerifiedMoneyLine[];tie:RupeeTie;payableMinor:string;allowUnpaid:boolean;lines:readonly SaleStorageLine[];invoiceDisplay:string;receipts:readonly Receipt[]};
function display(v:string,max=120){if(typeof v!=='string'||!v.trim()||v.trim()!==v||[...v].length>max||/[\u0000-\u001f\u007f]/u.test(v))throw invalid('billing','Review the verified document format.');return v;}
function snapshot(v:Snapshot,empty=false){if(!v||typeof v!=='object'||Array.isArray(v)||(!empty&&!Object.keys(v).length))throw invalid('billing','Verified document details are required.');return JSON.stringify(v);}
function sameSeries(x:Series,y:Series){return x.branchId===y.branchId&&x.registrationId===y.registrationId&&x.registrationVersion===y.registrationVersion&&x.financialYearKey===y.financialYearKey&&x.classification===y.classification&&x.seriesRef===y.seriesRef&&x.seriesKey===y.seriesKey&&x.prefix===y.prefix&&x.seriesVersion===y.seriesVersion&&x.bindingVersion===y.bindingVersion&&x.documentPolicyRef===y.documentPolicyRef&&x.templateRevision===y.templateRevision;}
/** Internal transaction-only persistence. Caller holds current identity guard and
 * ordered source/customer/product/discount/wallet/stock locks; it has verified the
 * reviewed fingerprint, actual owner effects, tax policy, document format and unpaid
 * policy. No HTTP exposure, formatter selection, provider call or transaction commit.
 * Only invoke after all preceding locks; invoice counter is allocated last. */
export async function lockSaleDocumentWriter(tx:Tx,a:AuthorizedIdentity,expected:Series){
 requireActions(a,'sales.pos.view','sales.pos.quote','sales.pos.complete');
 const scope=await resolveScope(a,'sales.pos.complete',expected.branchId,'ACTIVE_WRITE',tx);
 if(scope.type!=='BRANCH'||scope.registration?.id!==expected.registrationId||scope.registration?.version!==expected.registrationVersion)throw denied();
 const actual=await currentSaleSeries(tx,expected);if(!actual||!sameSeries(actual,expected))throw stale();
 const series=await tx('sales_series').where({id:actual.seriesRef,legal_scope_key:actual.registrationId,financial_year_key:actual.financialYearKey,classification:actual.classification,active:true,version:actual.seriesVersion}).forUpdate().first('next_number');
 if(!series)throw stale();
 const counter=saleMinor(String(series.next_number),'invoiceNumber',true);
 if(BigInt(counter)>=9223372036854775807n)throw invalid('billing','The billing series has reached its supported limit.');
 let used=false;
 return {counter,async write(x:SaleStorageInput,operationKey:Buffer,finance?:SaleFinanceAssembly,estimateSource?:EstimateOperationSource){
  requireActions(a,'sales.pos.complete');
  if(used||operationKey.length<32||typeof x.allowUnpaid!=='boolean')throw invalid('billing','Review the current sale before completing.');
  const input=parseSaleQuote(x.input),saleId=id(x.saleId,'sale'),requestKey=id(x.requestKey,'requestKey');
  if(input.branchId!==actual.branchId||x.lines.length!==input.lines.length||x.money.length!==input.lines.length||x.receipts.length!==input.payments.length)throw invalid('lines','Review the verified bill items and receipts.');
  if(!/^\d{4}-\d{2}-\d{2}$/.test(x.businessDate)||!Number.isFinite(Date.parse(x.businessDate))||new Date(x.businessDate+'T00:00:00.000Z').toISOString().slice(0,10)!==x.businessDate)throw invalid('billing','Review the verified business date.');
  const totals=reconcileSaleMoney(x.money,x.tie,x.payableMinor);
  if(totals.classification!==actual.classification)throw invalid('billing','Review the bill classification.');
  const payments=reviewPayments(totals.payableMinor,input.payments,a.actions.includes('sales.pos.payment_record'),x.allowUnpaid);
  if(estimateSource){requireActions(a,'estimates.view','estimates.convert');if(finance)throw denied();}
  const source=canonicalSaleOperationSource(estimateSource??finance?.source);
  if(estimateSource&&source?.kind!=='ESTIMATE')throw denied();
  let expectedFinanceMinor:string|undefined;
  if(finance!==undefined){requireActions(a,'finance.do.lookup','sales.pos.payment_record');if(source?.kind!=='FINANCE_DO'||typeof finance.assemble!=='function')throw invalid('billing','Review the current finance allocation.');expectedFinanceMinor=saleMinor(finance.expectedFinanceMinor,'finance',true);if(BigInt(expectedFinanceMinor)+BigInt(payments.paidMinor)>BigInt(totals.payableMinor))throw invalid('payments','The customer payment exceeds the finance down payment.');}
  const refs=x.lines.map(l=>id(l.id,'lineRef'));if(new Set(refs).size!==refs.length)throw invalid('lines','Review distinct bill items.');
  const lines=x.lines.map((l,i)=>{
   const q=input.lines[i]!,m=x.money[i]!;if(q.lineKey!==l.lineKey||q.lineKey!==m.lineKey)throw invalid('lines','Review the verified bill items.');
   return {id:refs[i],sale_id:saleId,ordinal:i+1,sku_id:q.skuId,unit_id:q.unitId,entered_qty:q.qty,base_qty:saleQuantity(l.baseQty),conversion_numerator:saleMinor(l.numerator,'conversion',true),conversion_denominator:saleMinor(l.denominator,'conversion',true),unit_price_minor:saleMinor(l.unitPriceMinor,'price'),product_snapshot:snapshot(l.product),rate_snapshot:snapshot(l.rate),tax_snapshot:snapshot(l.tax),discount_snapshot:snapshot(l.discount,true),price_basis:m.basis,classification:m.classification,pre_discount_minor:m.grossMinor,item_discount_minor:m.itemDiscountMinor,bill_discount_minor:m.billDiscountMinor,post_tax_discount_minor:m.postTaxDiscountMinor,taxable_minor:m.taxableMinor,cgst_minor:m.cgstMinor,sgst_minor:m.sgstMinor,igst_minor:m.igstMinor,tax_total_minor:String(BigInt(m.cgstMinor)+BigInt(m.sgstMinor)+BigInt(m.igstMinor)),line_payable_minor:m.linePayableMinor};
  });
  const receipts=input.payments.map((p,i)=>({id:randomUUID(),sale_id:saleId,ordinal:i+1,mode:p.mode,amount_minor:p.amountMinor,reference_display:p.reference??null,receipt_display:display(x.receipts[i]!.display),receipt_template_revision:display(x.receipts[i]!.templateRevision,160)}));
  if(new Set(receipts.map(r=>r.receipt_display)).size!==receipts.length)throw invalid('billing','Review distinct verified receipt numbers.');
  const financeReceipt=finance?.receipt;
  if(finance&&(!financeReceipt||receipts.length>=20||receipts.some(r=>r.receipt_display===financeReceipt.display)))throw invalid('billing','Complete the verified separate finance receipt setup.');
  const financeDocument=financeReceipt?{finance_receipt_ref:randomUUID(),finance_receipt_display:display(financeReceipt.display),finance_receipt_template_revision:display(financeReceipt.templateRevision,160)}:{};
  const invoice=display(x.invoiceDisplay),customer=snapshot(x.customer),registration=snapshot(x.registration),policy=snapshot(x.policy);
  const digest=saleOperationDigest(operationKey,input,requestKey,source);
  used=true;
  if(await tx('sales_series').where({id:actual.seriesRef,next_number:counter,version:actual.seriesVersion,active:true}).update({next_number:String(BigInt(counter)+1n)})!==1)throw stale();
  await tx('sales_document').insert({id:saleId,branch_id:actual.branchId,customer_id:input.customerId,customer_snapshot:customer,registration_snapshot:registration,legal_scope_key:actual.registrationId,financial_year_key:actual.financialYearKey,classification:actual.classification,series_id:actual.seriesRef,series_key:actual.seriesKey,number_counter:counter,invoice_display:invoice,business_date:x.businessDate,completed_by:a.user.id,policy_snapshot:policy,template_revision:actual.templateRevision,gross_minor:totals.grossMinor,discount_minor:totals.discountMinor,tax_minor:totals.taxMinor,rounding_adjustment_minor:totals.roundingMinor,payable_minor:totals.payableMinor,paid_minor:payments.paidMinor,...(expectedFinanceMinor===undefined?{}:{expected_finance_minor:expectedFinanceMinor,...financeDocument}),assembly_state:'ASSEMBLING'});
  await tx('sales_line').insert(lines);
  const units=input.lines.flatMap((q,i)=>q.serialUnitRefs.map(unit=>({sale_id:saleId,line_id:refs[i],sku_id:q.skuId,unit_id:unit})));
  if(units.length)await tx('sales_line_unit').insert(units);
  if(receipts.length)await tx('sales_allocation').insert(receipts);
  // No external work and no caught failure. Candidate link must be inserted while ASSEMBLING.
  if(finance)await finance.assemble(saleId,tx);
  await tx('sales_operation').insert({actor_id:a.user.id,action_key:'sales.pos.complete',request_key:requestKey,branch_id:actual.branchId,sale_id:saleId,digest});
  await tx('sales_audit').insert({id:randomUUID(),actor_id:a.user.id,action_key:'sales.pos.complete',request_key:requestKey,safe_changes:JSON.stringify({event:'sale_assembled',lines:lines.length,allocations:receipts.length,physicalUnits:units.length,...(source?.kind==='ESTIMATE'?{estimateSource:source}:{})})});
  if(await tx('sales_document').where({id:saleId,assembly_state:'ASSEMBLING'}).update({assembly_state:'COMPLETED'})!==1)throw stale();
  // Internal prepared result, never an HTTP confirmation before the outer Tx commits.
  return {saleRef:saleId,invoiceDisplay:invoice,payableMinor:totals.payableMinor,paidMinor:payments.paidMinor,outstandingMinor:payments.outstandingMinor,receiptDisplays:receipts.map(r=>r.receipt_display),...(expectedFinanceMinor===undefined?{}:{expectedFinanceMinor,customerOutstandingMinor:String(BigInt(payments.outstandingMinor)-BigInt(expectedFinanceMinor))})};
 }};
}
