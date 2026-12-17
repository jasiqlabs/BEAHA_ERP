import {noteWorkspaceChange} from '../../platform/workspace-changes.ts';
import {createHash,randomUUID} from 'node:crypto';
import type {AuthorizedIdentity,Tx} from '../identity/public.ts';
import {assertSamePayload,changeDigest,denied,id,invalid,requireActions,requireAdminKeys,stale} from '../identity/public.ts';
import {resolveScope} from '../locations/public.ts';
import {removePurchaseReturnStock} from '../inventory/public.ts';
import type {PurchaseReturnStockLine} from '../inventory/public.ts';
import {purchaseReturnReason,purchaseReturnSource} from './purchase-return-source-service.ts';
import {hasLaterPurchaseSettlement} from '../purchases/public.ts';
import {validatePurchaseReturnSelection,PurchaseReturnEligibilityError} from './purchase-return-eligibility.ts';
import {minor,purchaseSourceDigest,preparePurchaseReturn,settlementEntries,signPurchaseReturn,matchesPurchaseReturn,PurchaseReturnMoneyError,PurchaseReturnPermissionError} from './purchase-return-financial.ts';
import type {PurchaseSource,Authority,History,PriorAmounts,Settlement,Selection,Basis} from './purchase-return-financial.ts';
import {ApiFault} from '../../platform/http-fault.ts';
const ACTION='purchase_returns.complete',REFUND='purchase_returns.refund_record',CREDIT='purchase_returns.credit_record';
type Env=Readonly<Record<string,string|undefined>>;
type AuthorityRow={original_purchase_id:string;location_id:string;supplier_id:string;policy_revision:string;verification_ref:string;source_digest:string;allocation_rule:string;eligible_received_minor:string;basis_by_line:unknown;active:boolean};
type PostingRow={verification_ref:string;original_purchase_id:string;location_id:string;policy_revision:string;actor_id:string;effect_digest:string;template_revision:string;active:boolean};
type PriorRow={source_purchase_line_id:string;base_qty:string;gross_minor:string;discount_minor:string;taxable_minor:string;tax_minor:string;payable_minor:string;row_count:string};
type PriorComponent={source_purchase_line_id:string;ordinal:string;label:string;amount_minor:string;row_count:string};
type Operation={location_id:string;return_id:string;payload_digest:Buffer};
type OperationRow=Operation&{actor_id:string;action_key:string;request_key:string};
type Header={id:string;location_id:string;posted_by:string;assembly_state:string;number:string;posted_at:Date;total_minor:string;refund_minor:string;credit_minor:string;original_invoice_snapshot:{invoiceDisplay?:unknown}};
type Prepared=ReturnType<typeof preparePurchaseReturn>;
const hex=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{64}$/.test(v);
const config=()=>new ApiFault(409,{code:'RETURN_CONFIG_REQUIRED',message:'Verified supplier return and settlement rules are required. No purchase return has been saved.'});
const reReview=()=>new ApiFault(409,{code:'RETURN_REVIEW_REQUIRED',field:'lines',message:'Purchase return details, availability or policy have changed. Refresh and review before completing.'});
const required=(a:AuthorizedIdentity)=>requireActions(a,'purchase_returns.view','purchase_returns.lookup','purchase_returns.quote',ACTION,'purchases.cost_view');
function checked<T>(fn:()=>T):T{try{return fn();}catch(e){if(e instanceof PurchaseReturnEligibilityError)throw invalid(e.field,e.message);if(e instanceof PurchaseReturnPermissionError)throw denied();if(e instanceof PurchaseReturnMoneyError)throw invalid('settlement',e.message);throw e;}}
async function scoped(tx:Tx,a:AuthorizedIdentity,locationId:string,action:string,mode:'ACTIVE_WRITE'|'HISTORICAL_READ'){
 const loc=await resolveScope(a,action,locationId,mode,tx);if(loc.id!==locationId||loc.type!=='BRANCH'&&loc.type!=='WAREHOUSE')throw denied();
}
async function settlementScope(tx:Tx,a:AuthorizedIdentity,locationId:string,entries:readonly Settlement[],mode:'ACTIVE_WRITE'|'HISTORICAL_READ'){
 for(const action of [...new Set(entries.map(e=>e.kind==='SUPPLIER_REFUND'?REFUND:CREDIT))].sort()){requireActions(a,action);await scoped(tx,a,locationId,action,mode);}
}
export function matchPurchaseReturnAuthority(s:PurchaseSource,row:AuthorityRow|undefined):Authority|null{
 if(!row||row.active!==true||row.original_purchase_id!==s.purchaseRef||row.location_id!==s.locationId||row.supplier_id!==s.supplierId||row.source_digest!==purchaseSourceDigest(s)||row.allocation_rule!=='CUMULATIVE_HALF_UP'||!hex(row.policy_revision)||!hex(row.verification_ref)||!row.basis_by_line||typeof row.basis_by_line!=='object'||Array.isArray(row.basis_by_line))return null;
 try{if(minor(row.eligible_received_minor)>minor(s.paidMinor)||minor(s.paidMinor)>minor(s.payableMinor))return null;}catch(e){if(e instanceof PurchaseReturnMoneyError)return null;throw e;}
 const raw=row.basis_by_line as Record<string,unknown>,basisByLine:Record<string,Basis>={};
 if(Object.keys(raw).length!==s.lines.length)return null;
 for(const l of s.lines){const v=raw[l.sourceLineId];if(v!=='INCLUSIVE'&&v!=='EXCLUSIVE')return null;basisByLine[l.sourceLineId]=v;}
 return {purchaseRef:s.purchaseRef,locationId:s.locationId,policyRevision:row.policy_revision,verificationRef:row.verification_ref,eligibleReceivedMinor:row.eligible_received_minor,allocationRule:'CUMULATIVE_HALF_UP',basisByLine};
}
async function authority(tx:Tx,s:PurchaseSource){
 const rows=await tx('purchase_returns_verified_authority').where({original_purchase_id:s.purchaseRef,location_id:s.locationId,supplier_id:s.supplierId,active:true}).select('original_purchase_id','location_id','supplier_id','policy_revision','verification_ref','source_digest','allocation_rule','eligible_received_minor','basis_by_line','active').limit(2) as AuthorityRow[];
 return rows.length===1?matchPurchaseReturnAuthority(s,rows[0]):null;
}
/** Bounded grouped prior amounts and tax component ordinals, not unbounded
 * return-document history. Original header lock serializes the query with posting. */
async function financialHistory(tx:Tx,s:PurchaseSource):Promise<History>{
 const rows=await tx('purchase_returns_line').where({original_purchase_id:s.purchaseRef})
  .select('source_purchase_line_id',tx.raw('sum(base_qty)::text AS base_qty'),tx.raw('sum(allocated_gross_minor)::text AS gross_minor'),tx.raw('sum(allocated_discount_minor)::text AS discount_minor'),tx.raw('sum(allocated_taxable_minor)::text AS taxable_minor'),tx.raw('sum(allocated_tax_minor)::text AS tax_minor'),tx.raw('sum(allocated_total_minor)::text AS payable_minor'),tx.raw('count(*)::text AS row_count'))
  .groupBy('source_purchase_line_id').orderBy('source_purchase_line_id').limit(101) as PriorRow[];
 const amounts=await tx.raw("SELECT l.source_purchase_line_id,c.ordinality::text AS ordinal,c.part->>'label' AS label,sum((c.part->>'amountMinor')::numeric)::text AS amount_minor,count(*)::text AS row_count FROM purchase_returns_line l CROSS JOIN LATERAL jsonb_array_elements(l.allocated_tax_components) WITH ORDINALITY AS c(part,ordinality) WHERE l.original_purchase_id=?::uuid GROUP BY l.source_purchase_line_id,c.ordinality,c.part->>'label' ORDER BY l.source_purchase_line_id,c.ordinality,c.part->>'label' LIMIT 1601",[s.purchaseRef]);
 const components=amounts.rows as PriorComponent[];
 const headers=await tx('purchase_returns_document').where({original_purchase_id:s.purchaseRef,assembly_state:'COMPLETED'}).select(tx.raw('coalesce(sum(total_minor),0)::text AS total_minor'),tx.raw('coalesce(sum(refund_minor::numeric+credit_minor),0)::text AS settled_minor')).first() as {total_minor:string;settled_minor:string}|undefined;
 if(rows.length>100||components.length>1600||!headers)throw config();
 const source=new Map(s.lines.map(l=>[l.sourceLineId,l])),byLine=new Map<string,PriorComponent[]>();for(const c of components){const list=byLine.get(c.source_purchase_line_id)??[];list.push(c);byLine.set(c.source_purchase_line_id,list);}
 const lines:PriorAmounts[]=rows.map(r=>{const o=source.get(r.source_purchase_line_id)?.financial?.components,cs=byLine.get(r.source_purchase_line_id)??[];if(!o||cs.length!==o.length||cs.some((c,i)=>c.ordinal!==String(i+1)||c.label!==o[i]?.label||c.row_count!==r.row_count))throw config();return {sourceLineId:r.source_purchase_line_id,baseQty:String(r.base_qty),grossMinor:r.gross_minor,discountMinor:r.discount_minor,taxableMinor:r.taxable_minor,taxMinor:r.tax_minor,payableMinor:r.payable_minor,components:cs.map(c=>({label:c.label,amountMinor:c.amount_minor}))};});
 if([...byLine.keys()].some(k=>!rows.some(r=>r.source_purchase_line_id===k)))throw config();
 return {totalMinor:headers.total_minor,settledMinor:headers.settled_minor,lines};
}
const actor=(a:AuthorizedIdentity)=>({actorId:a.user.id,roleId:a.role.id,policyVersion:a.policyVersion});
/** Read-only signed financial review. No actual supplier record or stock write. */
export async function reviewPurchaseReturnFinancial(tx:Tx,a:AuthorizedIdentity,s:PurchaseSource,selection:Selection,reason:string,rawSettlement:unknown,env:Env=process.env){
 const entries=checked(()=>settlementEntries(rawSettlement,a.actions,'9223372036854775807'));
 await settlementScope(tx,a,s.locationId,entries,'ACTIVE_WRITE');
 const policy=await authority(tx,s);
 const unavailable={status:'CONFIG_REQUIRED' as const,invoiceDisplay:s.invoiceDisplay,selection,message:'Verified supplier return and settlement rules are required before calculating or completing this purchase return.'};
 if(!policy)return unavailable;
 const history=await financialHistory(tx,s);
 try{return signPurchaseReturn(preparePurchaseReturn(s,history,selection,reason,policy,actor(a),entries),Date.now(),requireAdminKeys(env).operation);}
 catch(e){if(e instanceof PurchaseReturnMoneyError)throw invalid('settlement',e.message);throw e;}
}
/** Stable exact effect digest for protected operator evidence, independent of
 * the quote token's expiry and request key. No HTTP provisioning or default. */
export function purchaseReturnEffectDigest(p:Prepared){
 return createHash('sha256').update(JSON.stringify(['BE17_POSTING_EFFECT_V1',p.context,p.rows])).digest('hex');
}
async function postingEvidence(tx:Tx,a:AuthorizedIdentity,s:PurchaseSource,policy:Authority,p:Prepared){
 const effect=purchaseReturnEffectDigest(p);
 const rows=await tx('purchase_returns_posting_authority').where({original_purchase_id:s.purchaseRef,location_id:s.locationId,policy_revision:policy.policyRevision,actor_id:a.user.id,effect_digest:effect,active:true}).select('verification_ref','original_purchase_id','location_id','policy_revision','actor_id','effect_digest','template_revision','active').limit(2) as PostingRow[];
 const e=rows[0];if(rows.length!==1||!e||e.active!==true||e.original_purchase_id!==s.purchaseRef||e.location_id!==s.locationId||e.actor_id!==a.user.id||e.policy_revision!==policy.policyRevision||e.effect_digest!==effect||!hex(e.verification_ref)||typeof e.template_revision!=='string'||!e.template_revision.trim()||[...e.template_revision].length>160)return null;
 if(await tx('purchase_returns_document').where({posting_verification_ref:e.verification_ref}).first('id'))return null;
 return {verificationRef:e.verification_ref,templateRevision:e.template_revision};
}
function fields(raw:unknown,keys:readonly string[]){if(!raw||typeof raw!=='object'||Array.isArray(raw)||Object.keys(raw).length!==keys.length||keys.some(k=>!Object.hasOwn(raw,k)))throw invalid('request','Review the purchase return request.');return raw as Record<string,unknown>;}
function parse(raw:unknown){
 const x=fields(raw,['quoteInput','reviewedFingerprint','requestKey']),q=fields(x.quoteInput,['locationId','originalPurchaseRef','lines','reason','settlement']);
 if(!Array.isArray(q.lines)||!q.lines.length||q.lines.length>100||typeof x.reviewedFingerprint!=='string'||!/^v1\.[1-9][0-9]{0,15}\.[0-9a-f]{64}$/.test(x.reviewedFingerprint))throw invalid('review','Review the selected purchase return items again.');
 return {locationId:id(q.locationId,'locationId'),originalPurchaseRef:id(q.originalPurchaseRef,'originalPurchaseRef'),lines:q.lines,reason:purchaseReturnReason(q.reason),settlement:q.settlement,reviewedFingerprint:x.reviewedFingerprint,requestKey:id(x.requestKey,'requestKey')};
}
async function prior(tx:Tx,a:AuthorizedIdentity,key:string){return tx<OperationRow>('purchase_returns_operation').where({actor_id:a.user.id,action_key:ACTION,request_key:key}).first('location_id','return_id','payload_digest');}
async function outcome(tx:Tx,a:AuthorizedIdentity,op:Operation){
 await scoped(tx,a,op.location_id,ACTION,'HISTORICAL_READ');
 const h=await tx<Header>('purchase_returns_document').where({id:op.return_id,location_id:op.location_id,posted_by:a.user.id,assembly_state:'COMPLETED'}).first('id','number','posted_at','total_minor','refund_minor','credit_minor','original_invoice_snapshot');
 if(!h||typeof h.original_invoice_snapshot?.invoiceDisplay!=='string'||!h.original_invoice_snapshot.invoiceDisplay.trim())throw stale();
 const refundMinor=String(h.refund_minor),creditMinor=String(h.credit_minor),totalMinor=String(h.total_minor);
 if(BigInt(refundMinor)>0n){requireActions(a,REFUND);await scoped(tx,a,op.location_id,REFUND,'HISTORICAL_READ');}
 if(BigInt(creditMinor)>0n){requireActions(a,CREDIT);await scoped(tx,a,op.location_id,CREDIT,'HISTORICAL_READ');}
 return {state:'CONFIRMED' as const,returnRef:h.id,returnNumber:String(h.number),originalInvoiceDisplay:h.original_invoice_snapshot.invoiceDisplay,completedAt:new Date(h.posted_at).toISOString(),totalMinor,refundMinor,creditMinor};
}
export async function purchaseReturnOperationStatus(tx:Tx,a:AuthorizedIdentity,requestValue:unknown){
 required(a);const op=await prior(tx,a,id(requestValue,'requestKey'));return op?outcome(tx,a,op):{state:'UNKNOWN' as const};
}
/** Called exclusively within the current authenticated mutation transaction.
 * All business effects share the same UoW. No provider I/O or posting by default. */
export async function completePurchaseReturn(tx:Tx,a:AuthorizedIdentity,raw:unknown,env:Env=process.env){
 required(a);const x=parse(raw),key=requireAdminKeys(env).operation;
 const entries=checked(()=>settlementEntries(x.settlement,a.actions,'9223372036854775807'));
 await scoped(tx,a,x.locationId,ACTION,'HISTORICAL_READ');await settlementScope(tx,a,x.locationId,entries,'HISTORICAL_READ');
 const digest=changeDigest(key,ACTION,x.originalPurchaseRef,{locationId:x.locationId,lines:x.lines,reason:x.reason,settlement:entries,reviewedFingerprint:x.reviewedFingerprint});
 await tx.raw('SELECT pg_advisory_xact_lock(hashtextextended(?,0))',['purchase_returns|'+a.user.id+'|'+ACTION+'|'+x.requestKey]);
 const old=await prior(tx,a,x.requestKey);if(old){if(old.location_id!==x.locationId)throw denied();assertSamePayload(old.payload_digest,digest);return outcome(tx,a,old);}
 await scoped(tx,a,x.locationId,ACTION,'ACTIVE_WRITE');await settlementScope(tx,a,x.locationId,entries,'ACTIVE_WRITE');
 const {source,eligibility}=await purchaseReturnSource(tx,a,x.locationId,x.originalPurchaseRef,'complete');
 if(await hasLaterPurchaseSettlement(tx,source.purchaseRef))throw config();
 const selection=checked(()=>validatePurchaseReturnSelection(eligibility,x.lines)),policy=await authority(tx,source);
 if(!policy)throw config();
 const history=await financialHistory(tx,source);
 const prepared=checked(()=>preparePurchaseReturn(source,history,selection,x.reason,policy,actor(a),entries));
 if(!matchesPurchaseReturn(x.reviewedFingerprint,prepared,Date.now(),key))throw reReview();
 const evidence=await postingEvidence(tx,a,source,policy,prepared);if(!evidence)throw config();
 const returnRef=randomUUID(),originals=new Map(source.lines.map(l=>[l.sourceLineId,l]));
 const rows=prepared.rows.map((v,i)=>{
  const original=originals.get(v.sourceLineId);if(!original)throw stale();
  const lineRef=randomUUID(),m=v.amounts;
  const stock:PurchaseReturnStockLine={lineRef,sourceLineRef:v.sourceLineId,skuId:original.skuId,kind:original.kind,serialized:original.serialized,baseQty:m.baseQty,unitRef:v.unitRef};
  return {stock,record:{id:lineRef,return_id:returnRef,original_purchase_id:source.purchaseRef,source_purchase_line_id:v.sourceLineId,ordinal:i+1,base_qty:m.baseQty,unit_id:v.unitRef,original_line_snapshot:JSON.stringify(original),allocated_gross_minor:m.grossMinor,allocated_discount_minor:m.discountMinor,allocated_taxable_minor:m.taxableMinor,allocated_tax_minor:m.taxMinor,allocated_tax_components:JSON.stringify(m.components),allocated_total_minor:m.payableMinor}};
 });
 const stock=await removePurchaseReturnStock(tx,a,{returnRef,originalPurchaseRef:source.purchaseRef,locationId:source.locationId,lines:rows.map(v=>v.stock)},key);
 if(stock.lines.length!==rows.length||stock.lines.some((v,i)=>v.lineRef!==rows[i]!.stock.lineRef||v.movementRefs.length!==(rows[i]!.stock.kind==='GOODS'?1:0)))throw stale();
 const date=await tx.raw("SELECT to_char(clock_timestamp() AT TIME ZONE 'Asia/Kolkata','YYYY-MM-DD') AS business_date"),p=prepared.result;
 await tx('purchase_returns_document').insert({id:returnRef,original_purchase_id:source.purchaseRef,location_id:source.locationId,supplier_id:source.supplierId,original_invoice_snapshot:JSON.stringify({invoiceDisplay:source.invoiceDisplay,invoiceDate:source.invoiceDate,supplierName:source.supplierName,originalPayableMinor:source.payableMinor,originalPaidMinor:source.paidMinor}),reason:x.reason,business_date:date.rows[0].business_date,posted_by:a.user.id,approved_return_policy_snapshot:JSON.stringify({...policy,postingVerificationRef:evidence.verificationRef}),total_minor:p.returnMinor,refund_minor:p.refundMinor,credit_minor:p.creditMinor,posting_verification_ref:evidence.verificationRef,posting_policy_revision:policy.policyRevision,template_revision:evidence.templateRevision,assembly_state:'ASSEMBLING'});
 await tx('purchase_returns_line').insert(rows.map(v=>v.record));
 if(entries.length)await tx('purchase_returns_settlement').insert(entries.map((v,i)=>({id:randomUUID(),return_id:returnRef,ordinal:i+1,kind:v.kind,amount_minor:v.amountMinor,recorded_mode_label:v.modeLabel??null,reference_display:v.reference??null})));
 await tx('purchase_returns_operation').insert({actor_id:a.user.id,action_key:ACTION,request_key:x.requestKey,location_id:source.locationId,return_id:returnRef,payload_digest:digest});
 noteWorkspaceChange(tx,source.locationId,'purchaseReturn','purchase','stock');
 await tx('purchase_returns_audit').insert({id:randomUUID(),actor_id:a.user.id,action_key:ACTION,request_key:x.requestKey,location_id:source.locationId,return_id:returnRef,safe_changes:JSON.stringify({lineCount:rows.length,totalMinor:p.returnMinor,refundMinor:p.refundMinor,creditMinor:p.creditMinor,policyVersion:a.policyVersion})});
 const changed=await tx('purchase_returns_document').where({id:returnRef,assembly_state:'ASSEMBLING'}).update({assembly_state:'COMPLETED'});if(changed!==1)throw stale();
 return outcome(tx,a,{location_id:source.locationId,return_id:returnRef,payload_digest:digest});
}
