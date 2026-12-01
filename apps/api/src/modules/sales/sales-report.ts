import type {AuthorizedIdentity,Tx} from '../identity/public.ts';
import {requireActions,denied,invalid,id,prefixPattern} from '../identity/public.ts';
import {reportLocationSelection} from '../locations/public.ts';
import {validReportDate,validReportRange,validReportPage} from '../../platform/report-input.ts';
function reportDate(v:string,field:string){if(!validReportDate(v))throw invalid(field,'Choose a valid date.');return v;}
function checkRange(from:string,to:string,limit:number){if(!validReportRange(from,to))throw invalid('to','Choose a date range of up to 366 days.');if(!validReportPage(limit))throw invalid('limit','Choose up to 50 records per page.');}

type Input={from:string;to:string;customerId?:string;skuId?:string};
type Doc={id:string;customer_id:string;customer:string;branch_id:string;reference:string;date:string;payable:string;paid?:string;outstanding?:string;gross?:string;discount?:string;tax?:string};
type Group={id:string;label:string;count:string;amount:string};
/** Posted sale authority; SKU-specific totals are matching lines, never header receipts. */
export async function salesReport(tx:Tx,a:AuthorizedIdentity,kind:'SALES'|'CUSTOMER_SALES',refs:readonly string[],input:Input,limit:number,anchor?:readonly [string,string]){
 if(kind!=='SALES'&&kind!=='CUSTOMER_SALES')throw denied();
 const action=kind==='SALES'?'reports.sales.view':'reports.customer_sales.view';
 const allowed=await reportLocationSelection(tx,a,action,refs,true);checkRange(input.from,input.to,limit);
 const customer=input.customerId===undefined?undefined:id(input.customerId,'customerId'),sku=input.skuId===undefined?undefined:id(input.skuId,'skuId');
 const q=tx('sales_document as s').where('s.assembly_state','COMPLETED').whereIn('s.branch_id',[...refs]).whereBetween('s.business_date',[input.from,input.to]);
 if(customer)q.where('s.customer_id',customer);
 if(sku)q.join(tx('sales_line').where('sku_id',sku).groupBy('sale_id').select('sale_id',tx.raw('sum(line_payable_minor)::text AS amount')).as('matching'),'matching.sale_id','s.id');
 const amount=sku?'matching.amount::numeric':'s.payable_minor';
 const baseTotals=await q.clone().select(tx.raw('count(*)::text AS total,coalesce(sum('+amount+'),0)::text AS amount'+(sku?'':',coalesce(sum(s.gross_minor),0)::text AS gross,coalesce(sum(s.discount_minor),0)::text AS discount,coalesce(sum(s.tax_minor),0)::text AS tax,coalesce(sum(s.paid_minor),0)::text AS paid,coalesce(sum(s.payable_minor-s.paid_minor),0)::text AS outstanding'))).first() as Record<string,string>|undefined;
 if(!baseTotals)throw new Error('Sales report totals invariant');
 if(kind==='CUSTOMER_SALES'){
  // One group per immutable customer identity; pick the latest scoped snapshot label.
  const groups=q.clone().groupBy('s.customer_id').select('s.customer_id as id',tx.raw('count(*)::text AS count,sum('+amount+')::text AS amount'));
  const labels=q.clone().distinctOn('s.customer_id').select('s.customer_id as id',tx.raw("s.customer_snapshot->>'name' AS label")).orderBy('s.customer_id').orderBy('s.business_date','desc').orderBy('s.id','desc');
  const groupQuery=tx.from(groups.as('g')).join(labels.as('n'),'n.id','g.id').select('g.*','n.label');if(anchor)groupQuery.where('g.id','>',anchor[1]);
  const rows=await groupQuery.orderBy('g.id').limit(limit+1) as Group[],page=rows.slice(0,limit),last=page.at(-1);
  return {rows:page,totals:{total:baseTotals.total,amount:baseTotals.amount},amountMeaning:sku?'MATCHING_LINES':'POSTED_PAYABLE',nextAnchor:rows.length>limit&&last?['customer',last.id] as [string,string]:undefined};
 }
 if(anchor){reportDate(anchor[0],'cursor');q.whereRaw('(s.business_date,s.id) < (?::date,?::uuid)',anchor);}
 const rows=await q.select('s.id','s.customer_id','s.branch_id','s.invoice_display as reference',tx.raw("s.customer_snapshot->>'name' AS customer"),tx.raw('s.business_date::text AS date'),tx.raw(amount+'::text AS payable'),...(sku?[]:[tx.raw('s.paid_minor::text AS paid'),tx.raw('(s.payable_minor-s.paid_minor)::text AS outstanding'),tx.raw('s.gross_minor::text AS gross'),tx.raw('s.discount_minor::text AS discount'),tx.raw('s.tax_minor::text AS tax')])).orderBy('s.business_date','desc').orderBy('s.id','desc').limit(limit+1) as Doc[],page=rows.slice(0,limit),last=page.at(-1);
 return {rows:page.map(r=>({id:r.id,reference:r.reference,date:r.date,customer:r.customer,location:allowed.get(r.branch_id)!.name,payable:r.payable,...(sku?{}:{gross:r.gross,discount:r.discount,tax:r.tax,paid:r.paid,outstanding:r.outstanding})})),totals:baseTotals,amountMeaning:sku?'MATCHING_LINES':'POSTED_PAYABLE',nextAnchor:rows.length>limit&&last?[last.date,last.id] as [string,string]:undefined};
}

/** BE14 Finance DO report receiving seam, completed sales only. Minimal
 * committed values and scoped invoice identity, not a general sales repository.
 * The finance owner joins its unique DO-use record in the same read snapshot. */
export async function financeReportSaleFacts(tx:Tx,a:AuthorizedIdentity,refs:readonly string[],input:{from:string;to:string;customerId?:string},limit:number){
 const allowed=await reportLocationSelection(tx,a,'reports.finance_do.view',refs,true);
 checkRange(input.from,input.to,limit);
 const customerId=input.customerId===undefined?undefined:id(input.customerId,'customerId');
 const q=tx('sales_document as s').where('s.assembly_state','COMPLETED').whereIn('s.branch_id',[...refs]).whereBetween('s.business_date',[input.from,input.to]).where('s.expected_finance_minor','>',0);
 if(customerId)q.where('s.customer_id',customerId);
 return {allowed,query:q.select('s.id','s.branch_id','s.customer_id','s.business_date','s.invoice_display as reference',tx.raw("s.customer_snapshot->>'name' AS customer"),'s.payable_minor','s.paid_minor','s.expected_finance_minor')};
}
