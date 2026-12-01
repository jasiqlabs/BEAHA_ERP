import type {AuthorizedIdentity,Tx} from '../identity/public.ts';
import {absent,denied,id,invalid,pageInput,requireActions,requireAdminKeys,cursorBinding,decodeCursor,encodeCursor,searchText} from '../identity/public.ts';
import {purchaseReturnReadLocations} from '../locations/public.ts';
const ACTION='purchase_returns.history',MAX=9223372036854775807n;
type Header={id:string;number:string;original_purchase_id:string;location_id:string;location_name:string;location_type:'BRANCH'|'WAREHOUSE';business_date:string;posted_at:Date;reason:string;total_minor?:string;refund_minor?:string;credit_minor?:string;original_invoice_snapshot:Record<string,unknown>};
type Line={ordinal:number;base_qty:string;unit_id:string|null;original_line_snapshot:Record<string,unknown>;allocated_gross_minor?:string;allocated_discount_minor?:string;allocated_taxable_minor?:string;allocated_tax_minor?:string;allocated_tax_components?:unknown;allocated_total_minor?:string};
type Settlement={ordinal:number;kind:'SUPPLIER_REFUND'|'SUPPLIER_CREDIT';amount_minor:string;recorded_mode_label:string|null;reference_display:string|null};
function inconsistent():never{throw invalid('return','The recorded purchase return details could not be confirmed. Contact your administrator.');}
function label(v:unknown,max=500):string{if(typeof v!=='string'||!v.trim()||[...v].length>max||/[\u0000-\u001f\u007f]/u.test(v))return inconsistent();return v;}
function reason(v:unknown):string{if(typeof v!=='string'||!v.trim()||[...v.trim()].length>500||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\p{Surrogate}]/u.test(v))return inconsistent();return v;}
function money(v:unknown){if(typeof v!=='string'||!/^(0|[1-9][0-9]{0,18})$/.test(v)||BigInt(v)>MAX)return inconsistent();return v;}
function quantity(v:unknown){if(typeof v!=='string'||!/^(0|[1-9][0-9]{0,11})(?:\.[0-9]{1,6})?$/.test(v)||!/[1-9]/.test(v))return inconsistent();return v.includes('.')?v.replace(/0+$/,'').replace(/\.$/,''):v;}
function scaled(v:string){const [w='0',f='']=v.split('.');return BigInt(w)*1000000n+BigInt(f.padEnd(6,'0'));}
function date(v:unknown,field:string){if(v===undefined)return undefined;if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v)||v.startsWith('0000-'))throw invalid(field,'Choose a valid date.');const d=new Date(v+'T00:00:00Z');if(!Number.isFinite(+d)||d.toISOString().slice(0,10)!==v)throw invalid(field,'Choose a valid date.');return v;}
function locations(v:unknown){if(v===undefined)return undefined;if(typeof v!=='string'||v.length>3700)throw invalid('locationIds','Choose up to 100 assigned locations.');const list=v.split(',').map(x=>id(x,'locationIds'));if(!list.length||list.length>100||new Set(list).size!==list.length)throw invalid('locationIds','Choose distinct assigned locations.');return list.sort();}
function amounts(h:Header){const totalMinor=money(h.total_minor),refundMinor=money(h.refund_minor),creditMinor=money(h.credit_minor);if(BigInt(refundMinor)+BigInt(creditMinor)>BigInt(totalMinor))return inconsistent();return {totalMinor,refundMinor,creditMinor};}
function summary(h:Header,a:AuthorizedIdentity){
 const number=money(h.number),s=h.original_invoice_snapshot;
 if(number==='0'||!s||h.location_type!=='BRANCH'&&h.location_type!=='WAREHOUSE')return inconsistent();
 return {returnRef:h.id,returnNumber:number,locationName:label(h.location_name),locationType:h.location_type,businessDate:h.business_date,completedAt:new Date(h.posted_at).toISOString(),originalInvoiceDisplay:label(s.invoiceDisplay,120),supplierName:label(s.supplierName,120),...(a.actions.includes('purchases.cost_view')?amounts(h):{}),...(a.actions.includes('purchases.view')?{originalPurchaseRef:h.original_purchase_id}:{})};
}
/** No current price/source rewrites. SQL projects only approved history data;
 * amounts and settlement details require independent current cost permission. */
function headers(tx:Tx,a:AuthorizedIdentity){
 const q=tx('purchase_returns_document as r').join(purchaseReturnReadLocations(tx,a).as('l'),'l.id','r.location_id').where('r.assembly_state','COMPLETED').select('r.id','r.number','r.original_purchase_id','r.location_id','r.posted_at','r.reason','l.name as location_name','l.type as location_type',tx.raw("to_char(r.business_date,'YYYY-MM-DD') AS business_date"));
 if(a.actions.includes('purchases.cost_view'))q.select('r.total_minor','r.refund_minor','r.credit_minor','r.original_invoice_snapshot');
 else q.select(tx.raw("jsonb_build_object('invoiceDisplay',r.original_invoice_snapshot->'invoiceDisplay','invoiceDate',r.original_invoice_snapshot->'invoiceDate','supplierName',r.original_invoice_snapshot->'supplierName') AS original_invoice_snapshot"));
 return q;
}
export async function listPurchaseReturnHistory(tx:Tx,a:AuthorizedIdentity,raw:unknown,env:Readonly<Record<string,string|undefined>>=process.env){
 requireActions(a,'purchase_returns.view',ACTION);
 const {q,limit,cursor}=pageInput(raw,['locationIds','from','to','numberSearch']);
 const selected=locations(q.locationIds),from=date(q.from,'from'),to=date(q.to,'to'),search=searchText(q.numberSearch);
 if(from&&to&&from>to)throw invalid('to','Choose an end date on or after the start date.');
 if(search&&[...search].length>120)throw invalid('numberSearch','Enter a valid original supplier invoice or return number.');
 if(selected){const allowed=await purchaseReturnReadLocations(tx,a).whereIn('l.id',selected);if(allowed.length!==selected.length)throw denied();}
 const key=requireAdminKeys(env).cursor,binding=cursorBinding(key,a,'purchase-return-history',{selected,from,to,search,limit}),anchor=decodeCursor(key,binding,cursor);
 const query=headers(tx,a);
 if(selected)query.whereIn('r.location_id',selected);if(from)query.where('r.business_date','>=',from);if(to)query.where('r.business_date','<=',to);
 if(search){const numeric=/^[1-9][0-9]{0,18}$/.test(search)&&BigInt(search)<=MAX;query.where(function(){this.whereRaw("lower(r.original_invoice_snapshot->>'invoiceDisplay')=lower(?)",[search]);if(numeric)this.orWhere('r.number',search);});}
 if(anchor)query.whereRaw('(r.business_date < ?::date OR (r.business_date = ?::date AND r.id > ?::uuid))',[anchor[0],anchor[0],anchor[1]]);
 const rows=await query.orderBy('r.business_date','desc').orderBy('r.id','asc').limit(limit+1) as Header[],page=rows.slice(0,limit),last=page.at(-1);
 return {items:page.map(h=>summary(h,a)),nextCursor:rows.length>limit&&last?encodeCursor(key,binding,[last.business_date,last.id]):null};
}
export async function purchaseReturnHistoryDetail(tx:Tx,a:AuthorizedIdentity,value:unknown){
 requireActions(a,'purchase_returns.view',ACTION);
 const ref=id(value,'returnRef'),h=await headers(tx,a).where('r.id',ref).first() as Header|undefined;if(!h)throw absent();
 const cost=a.actions.includes('purchases.cost_view'),lineQuery=tx('purchase_returns_line').where({return_id:h.id}).select('ordinal','base_qty','unit_id').orderBy('ordinal').limit(601);
 if(cost)lineQuery.select('original_line_snapshot','allocated_gross_minor','allocated_discount_minor','allocated_taxable_minor','allocated_tax_minor','allocated_tax_components','allocated_total_minor');
 else lineQuery.select(tx.raw("jsonb_build_object('baseQty',original_line_snapshot->'baseQty','kind',original_line_snapshot->'kind','serialized',original_line_snapshot->'serialized','productName',original_line_snapshot->'productName','unitLabel',original_line_snapshot->'unitLabel') AS original_line_snapshot"));
 const lines=await lineQuery as Line[];
 if(!lines.length||lines.length>600)return inconsistent();
 const items=lines.map((l,i)=>{
  const s=l.original_line_snapshot,baseQty=quantity(String(l.base_qty)),originalBaseQty=quantity(s?.baseQty),kind=s?.kind;
  if(l.ordinal!==i+1||!s||kind!=='GOODS'&&kind!=='SERVICE'||typeof s.serialized!=='boolean'||s.serialized!==Boolean(l.unit_id)||kind==='SERVICE'&&s.serialized||s.serialized&&baseQty!=='1'||scaled(baseQty)>scaled(originalBaseQty))return inconsistent();
  const core={ordinal:i+1,productName:label(s.productName),unitLabel:label(s.unitLabel,80),originalBaseQty,baseQty,serialized:s.serialized,kind};
  if(!cost)return core;
  const components=l.allocated_tax_components;if(!Array.isArray(components)||components.length>16)return inconsistent();
  const cs=components.map(v=>{if(!v||typeof v!=='object')return inconsistent();return {label:label(v.label,80),amountMinor:money(v.amountMinor)};});
  const m={grossMinor:money(l.allocated_gross_minor),discountMinor:money(l.allocated_discount_minor),taxableMinor:money(l.allocated_taxable_minor),taxMinor:money(l.allocated_tax_minor),payableMinor:money(l.allocated_total_minor),components:cs};
  if(BigInt(m.taxableMinor)+BigInt(m.taxMinor)!==BigInt(m.payableMinor)||cs.reduce((n,c)=>n+BigInt(c.amountMinor),0n)!==BigInt(m.taxMinor)||![BigInt(m.taxableMinor)+BigInt(m.discountMinor),BigInt(m.payableMinor)+BigInt(m.discountMinor)].includes(BigInt(m.grossMinor)))return inconsistent();
  return {...core,amounts:m};
 });
 const head=summary(h,a),s=h.original_invoice_snapshot,originalInvoiceDate=date(s.invoiceDate,'originalInvoiceDate');
 if(!originalInvoiceDate)return inconsistent();
 const core={...head,reason:reason(h.reason),originalInvoiceDate,lines:items};
 if(!cost)return core;
 const settlements=await tx('purchase_returns_settlement').where({return_id:h.id}).select('ordinal','kind','amount_minor','recorded_mode_label','reference_display').orderBy('ordinal').limit(21) as Settlement[];
 if(settlements.length>20)return inconsistent();
 const entries=settlements.map((l,i)=>{
  if(l.ordinal!==i+1||l.kind!=='SUPPLIER_REFUND'&&l.kind!=='SUPPLIER_CREDIT')return inconsistent();
  const amountMinor=money(l.amount_minor);if(amountMinor==='0')return inconsistent();
  return {ordinal:i+1,kind:l.kind,amountMinor,...(l.recorded_mode_label===null?{}:{modeLabel:label(l.recorded_mode_label,120)}),...(l.reference_display===null?{}:{reference:label(l.reference_display,160)})};
 });
 const originalPayableMinor=money(s.originalPayableMinor),originalPaidMinor=money(s.originalPaidMinor),total=amounts(h);
 if(BigInt(originalPaidMinor)>BigInt(originalPayableMinor)||BigInt(total.totalMinor)>BigInt(originalPayableMinor)||items.reduce((n,l)=>n+BigInt('amounts'in l&&l.amounts?l.amounts.payableMinor:inconsistent()),0n)!==BigInt(total.totalMinor)||entries.filter(e=>e.kind==='SUPPLIER_REFUND').reduce((n,e)=>n+BigInt(e.amountMinor),0n)!==BigInt(total.refundMinor)||entries.filter(e=>e.kind==='SUPPLIER_CREDIT').reduce((n,e)=>n+BigInt(e.amountMinor),0n)!==BigInt(total.creditMinor))return inconsistent();
 return {...core,originalPayableMinor,originalPaidMinor,settlements:entries};
}
