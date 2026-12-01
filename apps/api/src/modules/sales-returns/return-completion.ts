import {noteWorkspaceChange} from '../../platform/workspace-changes.ts';
import {randomUUID} from 'node:crypto';
import type {AuthorizedIdentity,Tx} from '../identity/public.ts';
import {id,invalid,denied,stale,requireActions,requireAdminKeys,changeDigest,assertSamePayload} from '../identity/public.ts';
import {resolveScope} from '../locations/public.ts';
import {creditForReturn} from '../wallet/public.ts';
import {returnUnits} from '../inventory/public.ts';
import type {SalesReturnStockLine} from '../inventory/public.ts';
import {ApiFault} from '../../platform/http-fault.ts';
import {prepareLockedReturnCompletion} from './return-source-service.ts';
import type {ReturnFinancialResolver} from './return-source-service.ts';
import {prepareSettlement,ReturnCompletionError} from './return-completion-plan.ts';

type Env=Readonly<Record<string,string|undefined>>;
const ACTION='sales_returns.complete',REFUND='sales_returns.refund_record',CREDIT='sales_returns.credit_record';
type Prepared=Awaited<ReturnType<typeof prepareLockedReturnCompletion>>;
type Command={branchId:string;originalSaleRef:string;lines:unknown;reason:unknown;settlement:unknown;reviewedFingerprint:unknown;requestKey:string};
type Operation={branch_id:string;return_id:string;payload_digest:Buffer};
type OperationRow=Operation&{actor_id:string;action_key:string;request_key:string};
type Header={id:string;branch_id:string;posted_by:string;assembly_state:string;number:string;posted_at:Date;total_minor:string;refund_minor:string;credit_minor:string;original_invoice_snapshot:{invoiceDisplay?:unknown}};
/** Server-only receiving seam: a qualified posting
 * policy owner must verify the exact proposed effects, actual refund evidence,
 * applicable accounting/document treatment and original sale before approval.
 * No default, HTTP-supplied verifier, seed or automatic activation. */
export type VerifyReturnPosting=(tx:Tx,a:AuthorizedIdentity,prepared:Prepared,digest:Buffer)=>Promise<{verificationRef:string;payloadDigest:Buffer;templateRevision?:string}|null>;
const unconfigured=()=>new ApiFault(409,{code:'RETURN_CONFIG_REQUIRED',message:'Verified return posting and settlement rules are required. No return has been saved.'});
const required=(a:AuthorizedIdentity)=>requireActions(a,'sales_returns.view','sales_returns.lookup','sales_returns.quote',ACTION);
function fields(raw:unknown,keys:readonly string[]){
 if(!raw||typeof raw!=='object'||Array.isArray(raw)||Object.keys(raw).length!==keys.length||keys.some(k=>!Object.hasOwn(raw,k)))throw invalid('request','Review the return request.');
 return raw as Record<string,unknown>;
}
function parse(raw:unknown):Command{
 const x=fields(raw,['quoteInput','reviewedFingerprint','requestKey']),q=fields(x.quoteInput,['branchId','originalSaleRef','lines','reason','settlement']);
 if(!Array.isArray(q.lines)||!q.lines.length||q.lines.length>100||typeof q.reason!=='string'||q.reason.length>2000||typeof x.reviewedFingerprint!=='string'||!/^v1\.[1-9][0-9]{0,15}\.[0-9a-f]{64}$/.test(x.reviewedFingerprint))throw invalid('review','Review the selected return items again.');
 return {branchId:id(q.branchId,'branchId'),originalSaleRef:id(q.originalSaleRef,'originalSaleRef'),lines:q.lines,reason:q.reason,settlement:q.settlement,reviewedFingerprint:x.reviewedFingerprint,requestKey:id(x.requestKey,'requestKey')};
}
async function scoped(tx:Tx,a:AuthorizedIdentity,branchId:string,action:string,mode:'ACTIVE_WRITE'|'HISTORICAL_READ'){
 const loc=await resolveScope(a,action,branchId,mode,tx);if(loc.type!=='BRANCH'||loc.id!==branchId)throw denied();
}
async function settlementScope(tx:Tx,a:AuthorizedIdentity,branchId:string,refund:string,credit:string,mode:'ACTIVE_WRITE'|'HISTORICAL_READ'){
 if(BigInt(refund)>0n){requireActions(a,REFUND);await scoped(tx,a,branchId,REFUND,mode);}
 if(BigInt(credit)>0n){requireActions(a,CREDIT,'wallet.credit','customers.lookup');await scoped(tx,a,branchId,CREDIT,mode);}
}
async function prior(tx:Tx,a:AuthorizedIdentity,key:string){
 return tx<OperationRow>('sales_returns_operation').where({actor_id:a.user.id,action_key:ACTION,request_key:key}).first('branch_id','return_id','payload_digest');
}
async function outcome(tx:Tx,a:AuthorizedIdentity,op:Operation){
 await scoped(tx,a,op.branch_id,ACTION,'HISTORICAL_READ');
 const h=await tx<Header>('sales_returns_document').where({id:op.return_id,branch_id:op.branch_id,posted_by:a.user.id,assembly_state:'COMPLETED'}).first('id','number','posted_at','total_minor','refund_minor','credit_minor','original_invoice_snapshot');
 if(!h||typeof h.original_invoice_snapshot?.invoiceDisplay!=='string'||!h.original_invoice_snapshot.invoiceDisplay.trim())throw stale();
 const refundMinor=String(h.refund_minor),creditMinor=String(h.credit_minor),totalMinor=String(h.total_minor);
 await settlementScope(tx,a,op.branch_id,refundMinor,creditMinor,'HISTORICAL_READ');
 return {state:'CONFIRMED' as const,returnRef:h.id,returnNumber:String(h.number),originalInvoiceDisplay:h.original_invoice_snapshot.invoiceDisplay,completedAt:new Date(h.posted_at).toISOString(),totalMinor,refundMinor,creditMinor};
}
/** Read only, actor-bound status; UNKNOWN does not mean the action failed. */
export async function returnOperationStatus(tx:Tx,a:AuthorizedIdentity,requestValue:unknown){
 required(a);const op=await prior(tx,a,id(requestValue,'requestKey'));return op?outcome(tx,a,op):{state:'UNKNOWN' as const};
}
/** Candidate same-UoW orchestration. The receiving controller must own a current
 * mutation authorization transaction, CSRF and origin checks. Route, action
 * grants are supplied by the protected receiving candidate. Any exception propagates
 * out of the transaction; no success is returned to a browser before commit. */
export async function completeReturnCandidate(tx:Tx,a:AuthorizedIdentity,raw:unknown,resolveFinancial:ReturnFinancialResolver,verifyPosting?:VerifyReturnPosting,env:Env=process.env){
 required(a);const x=parse(raw),key=requireAdminKeys(env).operation;
 let proposed:ReturnType<typeof prepareSettlement>;try{proposed=prepareSettlement(x.settlement,a.actions,'9223372036854775807');}catch(e){if(e instanceof ReturnCompletionError){if(e.code==='ACCESS_DENIED')throw denied();throw invalid('settlement',e.message);}throw e;}
 await scoped(tx,a,x.branchId,ACTION,'HISTORICAL_READ');
 await settlementScope(tx,a,x.branchId,proposed.refundMinor,proposed.creditMinor,'HISTORICAL_READ');
 const digest=changeDigest(key,ACTION,x.originalSaleRef,{branchId:x.branchId,lines:x.lines,reason:x.reason,settlement:proposed.entries,reviewedFingerprint:x.reviewedFingerprint});
 await tx.raw('SELECT pg_advisory_xact_lock(hashtextextended(?,0))',['sales_returns|'+a.user.id+'|'+ACTION+'|'+x.requestKey]);
 const old=await prior(tx,a,x.requestKey);
 if(old){if(old.branch_id!==x.branchId)throw denied();assertSamePayload(old.payload_digest,digest);return outcome(tx,a,old);}
 await scoped(tx,a,x.branchId,ACTION,'ACTIVE_WRITE');
 await settlementScope(tx,a,x.branchId,proposed.refundMinor,proposed.creditMinor,'ACTIVE_WRITE');
 if(!verifyPosting)throw unconfigured();
 const prepared=await prepareLockedReturnCompletion(tx,a,x,resolveFinancial);
 const {source,plan,reason,policy}=prepared;
 const evidence=await verifyPosting(tx,a,prepared,digest);
 if(!evidence||!/^[0-9a-f]{64}$/.test(evidence.verificationRef)||!Buffer.isBuffer(evidence.payloadDigest)||!evidence.payloadDigest.equals(digest)||evidence.templateRevision!==undefined&&(typeof evidence.templateRevision!=='string'||!evidence.templateRevision.trim()||evidence.templateRevision.length>160))throw unconfigured();
 const returnRef=randomUUID(),originalByLine=new Map(source.lines.map(l=>[l.sourceLineId,l]));
 const rows=plan.rows.map((v,i)=>{
  const original=originalByLine.get(v.sourceLineId);if(!original)throw stale();
  const lineRef=randomUUID(),m=v.amounts;
  const stock:SalesReturnStockLine={lineRef,sourceLineRef:v.sourceLineId,skuId:original.skuId,kind:original.kind,serialized:original.serialized,baseQty:m.baseQty,unitRef:v.unitRef,condition:v.condition};
  return {stock,record:{id:lineRef,return_id:returnRef,original_sale_id:source.saleRef,source_sale_line_id:v.sourceLineId,ordinal:i+1,base_qty:m.baseQty,unit_id:v.unitRef,condition:v.condition,original_line_snapshot:original,allocated_gross_minor:m.grossMinor,allocated_taxable_minor:m.taxableMinor,allocated_discount_minor:m.discountMinor,allocated_pre_tax_discount_minor:m.preTaxDiscountMinor,allocated_post_tax_discount_minor:m.postTaxDiscountMinor,allocated_cgst_minor:m.cgstMinor,allocated_sgst_minor:m.sgstMinor,allocated_igst_minor:m.igstMinor,allocated_total_minor:m.linePayableMinor}};
 });
 // Owner lock order: exclusive original sale -> wallet -> inventory -> number
 // and durable return. The wallet owner uses an opaque new source reference.
 let walletEntry:string|null=null;
 if(plan.creditMinor!=='0'){
  const credit=await creditForReturn({actor:a,branchId:source.branchId,customerId:source.customerId,returnRef,requestKey:x.requestKey,amountMinor:plan.creditMinor},tx,env);
  if(credit.status!=='CONFIRMED'||credit.amountMinor!==plan.creditMinor)throw stale();
  walletEntry=id(credit.entryRef,'credit');
 }
 const stock=await returnUnits(tx,a,{returnRef,originalSaleRef:source.saleRef,branchId:source.branchId,lines:rows.map(v=>v.stock)},key);
 if(stock.lines.length!==rows.length||stock.lines.some((v,i)=>v.lineRef!==rows[i]!.stock.lineRef||v.movementRefs.length!==(rows[i]!.stock.kind==='GOODS'?1:0)))throw stale();
 const date=await tx.raw("SELECT to_char(clock_timestamp() AT TIME ZONE 'Asia/Kolkata','YYYY-MM-DD') AS business_date");
 await tx('sales_returns_document').insert({id:returnRef,original_sale_id:source.saleRef,branch_id:source.branchId,customer_id:source.customerId,original_invoice_snapshot:{invoiceDisplay:source.invoiceDisplay,businessDate:source.businessDate,customerName:source.customerName,classification:source.classification,originalPayableMinor:source.payableMinor,originalPaidMinor:source.paidMinor,originalRoundingMinor:source.roundingAdjustmentMinor},reason,business_date:date.rows[0].business_date,posted_by:a.user.id,approved_return_policy_snapshot:{...policy,postingVerificationRef:evidence.verificationRef},total_minor:plan.totalMinor,refund_minor:plan.refundMinor,credit_minor:plan.creditMinor,document_rounding_minor:plan.documentRoundingMinor,template_revision:evidence.templateRevision??null,posting_verification_ref:evidence.verificationRef,posting_policy_revision:policy.policyRevision,assembly_state:'ASSEMBLING'});
 await tx('sales_returns_line').insert(rows.map(v=>v.record));
 if(plan.entries.length)await tx('sales_returns_settlement').insert(plan.entries.map((v,i)=>({id:randomUUID(),return_id:returnRef,ordinal:i+1,kind:v.kind,amount_minor:v.amountMinor,recorded_mode_label:v.modeLabel??null,reference_display:v.reference??null,wallet_entry_ref:v.kind==='INTERNAL_STORE_CREDIT'?walletEntry:null})));
 await tx('sales_returns_operation').insert({actor_id:a.user.id,action_key:ACTION,request_key:x.requestKey,branch_id:source.branchId,return_id:returnRef,payload_digest:digest});
 noteWorkspaceChange(tx,source.branchId,'salesReturn','sale','stock');
 await tx('sales_returns_audit').insert({id:randomUUID(),actor_id:a.user.id,action_key:ACTION,request_key:x.requestKey,branch_id:source.branchId,return_id:returnRef,safe_changes:{lineCount:rows.length,totalMinor:plan.totalMinor,refundMinor:plan.refundMinor,creditMinor:plan.creditMinor}});
 const updated=await tx('sales_returns_document').where({id:returnRef,assembly_state:'ASSEMBLING'}).update({assembly_state:'COMPLETED'});if(updated!==1)throw stale();
 return outcome(tx,a,{branch_id:source.branchId,return_id:returnRef,payload_digest:digest});
}
