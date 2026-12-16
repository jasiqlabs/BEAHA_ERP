import type {AuthorizedIdentity,Tx} from '../identity/public.ts';
import {absent,denied,id,invalid,pageInput,requireActions,requireAdminKeys,cursorBinding,decodeCursor,encodeCursor,searchText} from '../identity/public.ts';
import {returnReadBranches} from '../locations/public.ts';
import {returnCustomerSales} from '../sales/public.ts';
const ACTION='sales_returns.history';
const MAX=9223372036854775807n;
type Header={id:string;number:string;original_sale_id:string;branch_id:string;branch_name:string;business_date:string;posted_at:Date;reason:string;total_minor:string;refund_minor:string;credit_minor:string;document_rounding_minor:string;original_invoice_snapshot:Record<string,unknown>};
type Line={ordinal:number;base_qty:string;unit_id:string|null;condition:'RESALABLE'|'NON_RESALABLE'|'NOT_APPLICABLE';original_line_snapshot:Record<string,unknown>;allocated_gross_minor:string;allocated_discount_minor:string;allocated_pre_tax_discount_minor:string;allocated_post_tax_discount_minor:string;allocated_taxable_minor:string;allocated_cgst_minor:string;allocated_sgst_minor:string;allocated_igst_minor:string;allocated_total_minor:string};
type Settlement={ordinal:number;kind:'RECORDED_REFUND'|'INTERNAL_STORE_CREDIT';amount_minor:string;recorded_mode_label:string|null;reference_display:string|null};
function inconsistent():never{throw invalid('return','The stored return details could not be confirmed. Contact your administrator.');}
function text(v:unknown,max=500):string{if(typeof v!=='string'||!v.trim()||[...v].length>max||/[\u0000-\u001f\u007f]/u.test(v))return inconsistent();return v;}
function recordedReason(v:unknown):string{if(typeof v!=='string'||!v.trim()||[...v.trim()].length>500||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\p{Surrogate}]/u.test(v))return inconsistent();return v;}
function money(v:unknown,signed=false):string{const s=String(v);if(!(signed?/^(0|-?[1-9][0-9]{0,18})$/:/^(0|[1-9][0-9]{0,18})$/).test(s)||BigInt(s)>MAX||BigInt(s)<-MAX)return inconsistent();return s;}
function date(v:unknown,field:string){if(v===undefined)return undefined;if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v)||v.startsWith('0000-'))throw invalid(field,'Choose a valid date.');const d=new Date(v+'T00:00:00Z');if(!Number.isFinite(+d)||d.toISOString().slice(0,10)!==v)throw invalid(field,'Choose a valid date.');return v;}
function branches(v:unknown){if(v===undefined)return undefined;if(typeof v!=='string'||v.length>3700)throw invalid('branchIds','Choose up to 100 assigned branches.');const list=v.split(',').map(x=>id(x,'branchIds'));if(!list.length||list.length>100||new Set(list).size!==list.length)throw invalid('branchIds','Choose distinct assigned branches.');return list.sort();}
function summary(h:Header,a:AuthorizedIdentity){
 const number=money(h.number),totalMinor=money(h.total_minor),refundMinor=money(h.refund_minor),creditMinor=money(h.credit_minor),s=h.original_invoice_snapshot;
 if(number==='0'||BigInt(refundMinor)+BigInt(creditMinor)>BigInt(totalMinor)||!s)return inconsistent();
 return {returnRef:h.id,returnNumber:number,branchName:text(h.branch_name),businessDate:h.business_date,completedAt:new Date(h.posted_at).toISOString(),originalInvoiceDisplay:text(s.invoiceDisplay,120),customerName:text(s.customerName),totalMinor,refundMinor,creditMinor,...(a.actions.includes('sales.invoice.view')?{originalSaleRef:h.original_sale_id}:{})};
}
function headers(tx:Tx,a:AuthorizedIdentity){
 return tx('sales_returns_document as r').join(returnReadBranches(tx,a).as('b'),'b.id','r.branch_id').where('r.assembly_state','COMPLETED').select('r.id','r.number','r.original_sale_id','r.branch_id','r.posted_at','r.reason','r.total_minor','r.refund_minor','r.credit_minor','r.document_rounding_minor','r.original_invoice_snapshot','b.name as branch_name',tx.raw("to_char(r.business_date,'YYYY-MM-DD') AS business_date"));
}
export async function listReturnHistory(tx:Tx,a:AuthorizedIdentity,raw:unknown,env:Readonly<Record<string,string|undefined>>=process.env){
 requireActions(a,'sales_returns.view',ACTION);
 const {q,limit,cursor}=pageInput(raw,['branchIds','from','to','numberSearch','customerId']);
 const selected=branches(q.branchIds),from=date(q.from,'from'),to=date(q.to,'to'),search=searchText(q.numberSearch),customerId=q.customerId===undefined?undefined:id(q.customerId,'customerId');
 if(customerId)requireActions(a,'customers.view');
 if(from&&to&&from>to)throw invalid('to','Choose an end date on or after the start date.');
 if(search&&(!/^[1-9][0-9]{0,18}$/.test(search)||BigInt(search)>MAX))throw invalid('numberSearch','Enter a valid return number.');
 if(selected){const allowed=await returnReadBranches(tx,a).whereIn('l.id',selected);if(allowed.length!==selected.length)throw denied();}
 const key=requireAdminKeys(env).cursor,binding=cursorBinding(key,a,'sales-return-history',{selected,from,to,search,limit,...(customerId?{customerId}:{})}),anchor=decodeCursor(key,binding,cursor);
 const query=headers(tx,a);
 if(customerId)query.whereIn('r.original_sale_id',returnCustomerSales(tx,a,customerId));
 if(selected)query.whereIn('r.branch_id',selected);if(from)query.where('r.business_date','>=',from);if(to)query.where('r.business_date','<=',to);if(search)query.where('r.number',search);
 if(anchor)query.whereRaw('(r.business_date < ?::date OR (r.business_date = ?::date AND r.id > ?::uuid))',[anchor[0],anchor[0],anchor[1]]);
 const rows=await query.orderBy('r.business_date','desc').orderBy('r.id','asc').limit(limit+1) as Header[],page=rows.slice(0,limit),last=page.at(-1);
 return {items:page.map(h=>summary(h,a)),nextCursor:rows.length>limit&&last?encodeCursor(key,binding,[last.business_date,last.id]):null};
}
/** Return-owned immutable snapshots only; no original sale mutation, current
 * price lookup, policy evidence, raw physical identifiers or wallet references. */
export async function returnHistoryDetail(tx:Tx,a:AuthorizedIdentity,value:unknown){
 requireActions(a,'sales_returns.view',ACTION);
 const ref=id(value,'returnRef'),h=await headers(tx,a).where('r.id',ref).first() as Header|undefined;if(!h)throw absent();
 const [lines,settlements]=await Promise.all([
  tx('sales_returns_line').where({return_id:h.id}).select('ordinal','base_qty','unit_id','condition','original_line_snapshot','allocated_gross_minor','allocated_discount_minor','allocated_pre_tax_discount_minor','allocated_post_tax_discount_minor','allocated_taxable_minor','allocated_cgst_minor','allocated_sgst_minor','allocated_igst_minor','allocated_total_minor').orderBy('ordinal').limit(501),
  tx('sales_returns_settlement').where({return_id:h.id}).select('ordinal','kind','amount_minor','recorded_mode_label','reference_display').orderBy('ordinal').limit(21)
 ]) as [Line[],Settlement[]];
 if(!lines.length||lines.length>500||settlements.length>20)return inconsistent();
 const items=lines.map((l,i)=>{
  const s=l.original_line_snapshot,qty=String(l.base_qty),originalBaseQty=String(s?.baseQty);
  if(l.ordinal!==i+1||!/^(0|[1-9][0-9]{0,11})(?:\.[0-9]{1,6})?$/.test(qty)||!/[1-9]/.test(qty)||!/^(0|[1-9][0-9]{0,11})(?:\.[0-9]{1,6})?$/.test(originalBaseQty)||!/[1-9]/.test(originalBaseQty)||!['RESALABLE','NON_RESALABLE','NOT_APPLICABLE'].includes(l.condition)||!s||typeof s.serialized!=='boolean'||s.serialized!==Boolean(l.unit_id)||s.kind!=='GOODS'&&s.kind!=='SERVICE'||(s.kind==='SERVICE')!==(l.condition==='NOT_APPLICABLE'))return inconsistent();
  const amounts={baseQty:qty,grossMinor:money(l.allocated_gross_minor),discountMinor:money(l.allocated_discount_minor),preTaxDiscountMinor:money(l.allocated_pre_tax_discount_minor),postTaxDiscountMinor:money(l.allocated_post_tax_discount_minor),taxableMinor:money(l.allocated_taxable_minor),cgstMinor:money(l.allocated_cgst_minor),sgstMinor:money(l.allocated_sgst_minor),igstMinor:money(l.allocated_igst_minor),linePayableMinor:money(l.allocated_total_minor)};
  if(BigInt(amounts.preTaxDiscountMinor)+BigInt(amounts.postTaxDiscountMinor)!==BigInt(amounts.discountMinor)||BigInt(amounts.taxableMinor)+BigInt(amounts.cgstMinor)+BigInt(amounts.sgstMinor)+BigInt(amounts.igstMinor)-BigInt(amounts.postTaxDiscountMinor)!==BigInt(amounts.linePayableMinor))return inconsistent();
  return {ordinal:i+1,productName:text(s.productName),unitLabel:text(s.unitLabel,80),originalBaseQty,serialized:s.serialized,condition:l.condition,amounts};
 });
 const entries=settlements.map((l,i)=>{
  if(l.ordinal!==i+1||l.kind!=='RECORDED_REFUND'&&l.kind!=='INTERNAL_STORE_CREDIT')return inconsistent();
  const amountMinor=money(l.amount_minor);if(amountMinor==='0')return inconsistent();
  return {ordinal:i+1,kind:l.kind,amountMinor,...(l.recorded_mode_label===null?{}:{modeLabel:text(l.recorded_mode_label,120)}),...(l.reference_display===null?{}:{reference:text(l.reference_display,160)})};
 });
 const head=summary(h,a),documentRoundingMinor=money(h.document_rounding_minor,true),s=h.original_invoice_snapshot;
 if(items.reduce((n,l)=>n+BigInt(l.amounts.linePayableMinor),0n)+BigInt(documentRoundingMinor)!==BigInt(head.totalMinor)||entries.filter(e=>e.kind==='RECORDED_REFUND').reduce((n,e)=>n+BigInt(e.amountMinor),0n)!==BigInt(head.refundMinor)||entries.filter(e=>e.kind==='INTERNAL_STORE_CREDIT').reduce((n,e)=>n+BigInt(e.amountMinor),0n)!==BigInt(head.creditMinor))return inconsistent();
 const originalPayableMinor=money(s.originalPayableMinor),originalPaidMinor=money(s.originalPaidMinor);
 if(BigInt(originalPaidMinor)>BigInt(originalPayableMinor))return inconsistent();
 const originalBusinessDate=date(s.businessDate,'originalBusinessDate');if(!originalBusinessDate)return inconsistent();
 return {...head,reason:recordedReason(h.reason),originalBusinessDate,originalPayableMinor,originalPaidMinor,originalRoundingMinor:money(s.originalRoundingMinor,true),documentRoundingMinor,lines:items,settlements:entries};
}
