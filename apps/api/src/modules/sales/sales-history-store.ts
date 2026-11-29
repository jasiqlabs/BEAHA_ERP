import type {AuthorizedIdentity,IdentityAuthService,Tx} from '../identity/public.ts';
import {absent,denied,id,invalid,pageInput,requireActions,requireAdminKeys,cursorBinding,decodeCursor,encodeCursor,searchText,prefixPattern} from '../identity/public.ts';
import {saleReadBranches} from '../locations/public.ts';
import {renderSalePdf} from './sales-print.ts';
import {supportsInvoice} from './sales-print-template.ts';
import {saleMinor} from './sales-quote-input.ts';
type Req={token:unknown};
type Header={template_revision:string;id:string;branch_id:string;branch_name:string;invoice_display:string;business_date:string;completed_at:Date;customer_name:string;classification:'GST'|'LAWFUL_NON_GST';payable_minor:string;paid_minor:string;expected_finance_minor?:string;finance_receipt_ref?:string|null;finance_receipt_display?:string|null;gross_minor:string;discount_minor:string;tax_minor:string;rounding_adjustment_minor:string;anchor:string};
type Line={ordinal:number;product_label:string;unit_label:string;entered_qty:string;base_qty:string;unit_price_minor:string;pre_discount_minor:string;item_discount_minor:string;bill_discount_minor:string;taxable_minor:string;cgst_minor:string;sgst_minor:string;igst_minor:string;line_payable_minor:string};
type Receipt={id:string;ordinal:number;mode:'CASH'|'UPI'|'CARD'|'WALLET';amount_minor:string;receipt_display:string;recorded_at:Date};
const HISTORY='sales.history.view',INVOICE='sales.invoice.view',RECEIPT='sales.receipt.view';
function date(v:unknown,field:string){if(v===undefined)return undefined;if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v)||v.startsWith('0000-'))throw invalid(field,'Choose a valid date.');const d=new Date(v+'T00:00:00.000Z');if(!Number.isFinite(+d)||d.toISOString().slice(0,10)!==v)throw invalid(field,'Choose a valid date.');return v;}
function branches(v:unknown){if(v===undefined)return undefined;if(typeof v!=='string'||v.length>3700)throw invalid('branchIds','Choose up to 100 assigned branches.');const list=v.split(',').map(x=>id(x,'branchIds'));if(!list.length||list.length>100||new Set(list).size!==list.length)throw invalid('branchIds','Choose distinct assigned branches.');return list.sort();}
function summary(h:Header,a:AuthorizedIdentity){
 const payable=BigInt(saleMinor(String(h.payable_minor),'payableMinor')),paid=BigInt(saleMinor(String(h.paid_minor),'paidMinor'));
 const expected=BigInt(saleMinor(String(h.expected_finance_minor??'0'),'finance'));
 if(paid+expected>payable||!h.branch_name||!h.customer_name)throw invalid('sale','The recorded bill totals could not be confirmed.');
 return {id:h.id,branchName:h.branch_name,invoiceDisplay:h.invoice_display,businessDate:h.business_date,completedAt:new Date(h.completed_at).toISOString(),customerName:h.customer_name,classification:h.classification,payableMinor:String(payable),paidMinor:String(paid),outstandingMinor:String(payable-paid),...(expected>0n?{expectedFinanceMinor:String(expected),customerOutstandingMinor:String(payable-paid-expected)}:{}),allowedActions:[INVOICE,'sales.invoice.print',RECEIPT,'sales.receipt.print'].filter(k=>a.actions.includes(k)&&(!k.endsWith('.print')||supportsInvoice(h.classification,h.template_revision)))};
}
function headerQuery(tx:Tx,a:AuthorizedIdentity,action:typeof HISTORY|typeof INVOICE|typeof RECEIPT){
 return tx('sales_document as s').join(saleReadBranches(tx,a,action).as('b'),'b.id','s.branch_id').where('s.assembly_state','COMPLETED')
  .select('s.id','s.branch_id','s.invoice_display','s.classification','s.template_revision','s.completed_at','s.payable_minor','s.paid_minor','s.expected_finance_minor','s.finance_receipt_ref','s.finance_receipt_display','s.gross_minor','s.discount_minor','s.tax_minor','s.rounding_adjustment_minor')
  .select(tx.raw("to_char(s.business_date,'YYYY-MM-DD') AS business_date"),tx.raw("s.registration_snapshot->>'branchName' AS branch_name"),tx.raw("s.customer_snapshot->>'name' AS customer_name"),tx.raw("to_char(s.completed_at AT TIME ZONE 'UTC','YYYY-MM-DD\"T\"HH24:MI:SS.US\"Z\"') AS anchor"));
}
function receiptView(r:Receipt){return {id:r.id,ordinal:r.ordinal,mode:r.mode,amountMinor:String(r.amount_minor),receiptDisplay:r.receipt_display,recordedAt:new Date(r.recorded_at).toISOString()};}
/** Only immutable committed records; scope is part of the SQL query before rows,
 * not a UI-only filter. No protected snapshots, internal evidence or live pricing. */
export class SalesHistoryStore{
 constructor(private readonly auth:IdentityAuthService,private readonly env:Readonly<Record<string,string|undefined>>){}
 list(req:Req,input:unknown){
  const {q,limit,cursor}=pageInput(input,['branchIds','from','to','invoiceSearch','customerId']);
  const selected=branches(q.branchIds),from=date(q.from,'from'),to=date(q.to,'to'),search=searchText(q.invoiceSearch),customerId=q.customerId===undefined?undefined:id(q.customerId,'customerId');
  if(from&&to&&from>to)throw invalid('to','Choose an end date on or after the start date.');
  const key=requireAdminKeys(this.env).cursor;
  return this.auth.authorize(req.token,{actions:[HISTORY],interactive:true},async(tx,a)=>{
   if(selected){const authorized=await saleReadBranches(tx,a,HISTORY).whereIn('l.id',selected);if(authorized.length!==selected.length)throw denied();}
   const binding=cursorBinding(key,a,'sales-history',{selected,from,to,search,customerId,limit}),anchor=decodeCursor(key,binding,cursor);
   const query=headerQuery(tx,a,HISTORY);
   if(selected)query.whereIn('s.branch_id',selected);if(from)query.where('s.business_date','>=',from);if(to)query.where('s.business_date','<=',to);
   if(customerId)query.where('s.customer_id',customerId);
   if(search)query.whereRaw("s.invoice_display LIKE ? ESCAPE '!'",[prefixPattern(search)]);
   if(anchor)query.whereRaw('(s.completed_at,s.id) < (?::timestamptz,?::uuid)',anchor);
   const rows=await query.orderBy('s.completed_at','desc').orderBy('s.id','desc').limit(limit+1) as Header[],page=rows.slice(0,limit),last=page.at(-1);
   return {items:page.map(r=>summary(r,a)),nextCursor:rows.length>limit&&last?encodeCursor(key,binding,[last.anchor,last.id]):null};
  });
 }
 invoice(req:Req,saleValue:unknown){
  const saleId=id(saleValue,'sale');
  return this.auth.authorize(req.token,{actions:[INVOICE],interactive:true},async(tx,a)=>{
   const h=await headerQuery(tx,a,INVOICE).where('s.id',saleId).first() as Header|undefined;if(!h)throw absent();
   const lines=await tx('sales_line').where({sale_id:h.id}).orderBy('ordinal').select('ordinal','entered_qty','base_qty','unit_price_minor','pre_discount_minor','item_discount_minor','bill_discount_minor','taxable_minor','cgst_minor','sgst_minor','igst_minor','line_payable_minor',tx.raw("product_snapshot->>'name' AS product_label"),tx.raw("product_snapshot->>'unitLabel' AS unit_label")) as Line[];
   if(!lines.length||lines.length>100||lines.some(l=>!l.product_label||!l.unit_label))throw invalid('sale','The stored invoice details could not be confirmed.');
   return {...summary(h,a),grossMinor:String(h.gross_minor),discountMinor:String(h.discount_minor),taxMinor:String(h.tax_minor),roundingMinor:String(h.rounding_adjustment_minor),lines:lines.map(l=>({ordinal:l.ordinal,productLabel:l.product_label,unitLabel:l.unit_label,qty:String(l.entered_qty),baseQty:String(l.base_qty),unitPriceMinor:String(l.unit_price_minor),grossMinor:String(l.pre_discount_minor),itemDiscountMinor:String(l.item_discount_minor),billDiscountMinor:String(l.bill_discount_minor),taxableMinor:String(l.taxable_minor),cgstMinor:String(l.cgst_minor),sgstMinor:String(l.sgst_minor),igstMinor:String(l.igst_minor),lineTotalMinor:String(l.line_payable_minor)}))};
  });
 }
 async print(req:Req,saleValue:unknown,receiptValue?:unknown){
  const saleId=id(saleValue,'sale'),receiptId=receiptValue===undefined?undefined:id(receiptValue,'receipt');
  const action=receiptId===undefined?'sales.invoice.print':'sales.receipt.print';
  const snapshot=await this.auth.authorize(req.token,{actions:[action],interactive:true},async(tx,a)=>{
   const h=await tx('sales_document as s').join(saleReadBranches(tx,a,action).as('b'),'b.id','s.branch_id').where({'s.id':saleId,'s.assembly_state':'COMPLETED'}).select('s.*',tx.raw("to_char(s.business_date,'YYYY-MM-DD') AS business_date")).first();
   if(!h)throw absent();
   const allocations=await tx('sales_allocation').where({sale_id:saleId}).orderBy('ordinal').limit(21);
   if(receiptId!==undefined&&!allocations.some(r=>r.id===receiptId)&&h.finance_receipt_ref!==receiptId)throw absent();
   const lines=await tx('sales_line').where({sale_id:saleId}).orderBy('ordinal').limit(101);
   return {h,lines,allocations};
  });
  return renderSalePdf(snapshot.h,snapshot.lines,snapshot.allocations,receiptId);
 }
 receipts(req:Req,saleValue:unknown){
  const saleId=id(saleValue,'sale');
  return this.auth.authorize(req.token,{actions:[RECEIPT],interactive:true},async(tx,a)=>{
   const h=await headerQuery(tx,a,RECEIPT).where('s.id',saleId).first() as Header|undefined;if(!h)throw absent();
   const rows=await tx('sales_allocation').where({sale_id:h.id}).orderBy('ordinal').select('id','ordinal','mode','amount_minor','receipt_display','recorded_at') as Receipt[];
   if(rows.length>20||rows.reduce((n,r)=>n+BigInt(saleMinor(String(r.amount_minor),'payments',true)),0n)!==BigInt(saleMinor(String(h.paid_minor),'paidMinor')))throw invalid('sale','The stored receipts could not be confirmed.');
   const sale=summary(h,a),expected=sale.expectedFinanceMinor;
   if(expected!==undefined&&(!h.finance_receipt_ref||!h.finance_receipt_display||rows.length>=20||rows.some(r=>r.id===h.finance_receipt_ref||r.receipt_display===h.finance_receipt_display)))throw invalid('sale','The stored finance receipt could not be confirmed.');
   return {sale,items:rows.map(receiptView),...(expected===undefined?{}:{financeReceipt:{id:h.finance_receipt_ref!,receiptDisplay:h.finance_receipt_display!,expectedFinanceMinor:expected,recordedAt:sale.completedAt}})};
  });
 }
}
