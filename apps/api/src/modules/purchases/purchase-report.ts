import type {AuthorizedIdentity,Tx} from '../identity/public.ts';
import {requireActions,denied,invalid,id,prefixPattern} from '../identity/public.ts';
import {reportLocationSelection} from '../locations/public.ts';
import {validReportDate,validReportRange,validReportPage} from '../../platform/report-input.ts';
function reportDate(v:string,field:string){if(!validReportDate(v))throw invalid(field,'Choose a valid date.');return v;}
function checkRange(from:string,to:string,limit:number){if(!validReportRange(from,to))throw invalid('to','Choose a date range of up to 366 days.');if(!validReportPage(limit))throw invalid('limit','Choose up to 50 records per page.');}

type Input={from:string;to:string;supplierId?:string;skuId?:string};
type Doc={id:string;location_id:string;supplier:string;reference:string;date:string;payable?:string;paid?:string;outstanding?:string};
type Group={id:string;label:string;count:string;amount?:string};
/** Costs are excluded from both SQL projection and aggregates without the established sensitive grant. */
export async function purchaseReport(tx:Tx,a:AuthorizedIdentity,kind:'PURCHASE'|'SUPPLIER_PURCHASE',refs:readonly string[],input:Input,limit:number,anchor?:readonly [string,string]){
 if(kind!=='PURCHASE'&&kind!=='SUPPLIER_PURCHASE')throw denied();
 const action=kind==='PURCHASE'?'reports.purchase.view':'reports.supplier_purchase.view';
 const allowed=await reportLocationSelection(tx,a,action,refs,false);checkRange(input.from,input.to,limit);
 const supplier=input.supplierId===undefined?undefined:id(input.supplierId,'supplierId'),sku=input.skuId===undefined?undefined:id(input.skuId,'skuId'),cost=a.actions.includes('purchases.cost_view');
 const q=tx('purchases_document as d').where('d.state','COMPLETED').whereIn('d.location_id',[...refs]).whereBetween('d.invoice_date',[input.from,input.to]);
 if(supplier)q.where('d.supplier_id',supplier);
 if(sku){const lines=tx('purchases_line').where('sku_id',sku).groupBy('document_id').select('document_id');if(cost)lines.select(tx.raw('sum(payable_minor)::text AS amount'));q.join(lines.as('matching'),'matching.document_id','d.id');}
 const amount=sku?'matching.amount::numeric':'d.payable_minor';
 const totals=await q.clone().select(tx.raw('count(*)::text AS total'+(cost?',coalesce(sum('+amount+'),0)::text AS amount'+(sku?'':',coalesce(sum(d.paid_minor),0)::text AS paid,coalesce(sum(d.payable_minor-d.paid_minor),0)::text AS outstanding'):''))).first() as Record<string,string>|undefined;
 if(!totals)throw new Error('Purchase report totals invariant');
 if(kind==='SUPPLIER_PURCHASE'){
  const groups=q.clone().groupBy('d.supplier_id').select('d.supplier_id as id',tx.raw('count(*)::text AS count'));
  if(cost)groups.select(tx.raw('sum('+amount+')::text AS amount'));
  const labels=q.clone().distinctOn('d.supplier_id').select('d.supplier_id as id',tx.raw("d.supplier_snapshot->>'name' AS label")).orderBy('d.supplier_id').orderBy('d.invoice_date','desc').orderBy('d.id','desc');
  const groupQuery=tx.from(groups.as('g')).join(labels.as('n'),'n.id','g.id').select('g.*','n.label');if(anchor)groupQuery.where('g.id','>',anchor[1]);
  const rows=await groupQuery.orderBy('g.id').limit(limit+1) as Group[],page=rows.slice(0,limit),last=page.at(-1);
  const groupTotals:Record<string,string>={total:totals.total};if(cost)groupTotals.amount=totals.amount;
  return {rows:page,totals:groupTotals,amountMeaning:cost?(sku?'MATCHING_LINES':'POSTED_PAYABLE'):null,nextAnchor:rows.length>limit&&last?['supplier',last.id] as [string,string]:undefined};
 }
 if(anchor){reportDate(anchor[0],'cursor');q.whereRaw('(d.invoice_date,d.id) < (?::date,?::uuid)',anchor);}
 const rows=await q.select('d.id','d.location_id','d.supplier_invoice_display as reference',tx.raw("d.supplier_snapshot->>'name' AS supplier"),tx.raw('d.invoice_date::text AS date'),...(cost?[tx.raw(amount+'::text AS payable'),...(sku?[]:[tx.raw('d.paid_minor::text AS paid'),tx.raw('(d.payable_minor-d.paid_minor)::text AS outstanding')])]:[])).orderBy('d.invoice_date','desc').orderBy('d.id','desc').limit(limit+1) as Doc[],page=rows.slice(0,limit),last=page.at(-1);
 return {rows:page.map(r=>({id:r.id,reference:r.reference,date:r.date,supplier:r.supplier,location:allowed.get(r.location_id)!.name,...(cost?{payable:r.payable,...(sku?{}:{paid:r.paid,outstanding:r.outstanding})}:{})})),totals,amountMeaning:cost?(sku?'MATCHING_LINES':'POSTED_PAYABLE'):null,nextAnchor:rows.length>limit&&last?[last.date,last.id] as [string,string]:undefined};
}
