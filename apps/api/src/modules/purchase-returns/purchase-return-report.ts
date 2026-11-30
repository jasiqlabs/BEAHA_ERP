import type {AuthorizedIdentity,Tx} from '../identity/public.ts';
import {invalid,id} from '../identity/public.ts';
import {reportLocationSelection} from '../locations/public.ts';
import {validReportDate,validReportRange,validReportPage} from '../../platform/report-input.ts';
function validate(from:string,to:string,limit:number){if(!validReportRange(from,to))throw invalid('to','Choose a date range of up to 366 days.');if(!validReportPage(limit))throw invalid('limit','Choose up to 50 records per page.');}

type Row={id:string;number:string;location_id:string;party:string;original:string;date:string;amount?:string;refund?:string;credit?:string};
/** Immutable completed return facts; matching SKU lines exclude document-only settlement/rounding. */
export async function purchaseReturnReport(tx:Tx,a:AuthorizedIdentity,refs:readonly string[],input:{from:string;to:string;supplierId?:string;skuId?:string},limit:number,anchor?:readonly [string,string]){
 const allowed=await reportLocationSelection(tx,a,'reports.purchase_return.view',refs,false);validate(input.from,input.to,limit);
 const party=input.supplierId===undefined?undefined:id(input.supplierId,'supplierId'),sku=input.skuId===undefined?undefined:id(input.skuId,'skuId'),cost=a.actions.includes('purchases.cost_view');
 const q=tx('purchase_returns_document as r').where('r.assembly_state','COMPLETED').whereIn('r.location_id',[...refs]).whereBetween('r.business_date',[input.from,input.to]);
 if(party)q.where('r.supplier_id',party);
 if(sku){
  const lines=tx('purchase_returns_line').whereRaw("original_line_snapshot->>'skuId' = ?",[sku]).groupBy('return_id').select('return_id');
  if(cost)lines.select(tx.raw('sum(allocated_total_minor)::text AS amount'));
  q.join(lines.as('matching'),'matching.return_id','r.id');
 }
 const amount=sku?'matching.amount::numeric':'r.total_minor';
 const totals=await q.clone().select(tx.raw('count(*)::text AS total'+(cost?',coalesce(sum('+amount+'),0)::text AS amount'+(sku?'':',coalesce(sum(r.refund_minor),0)::text AS refund,coalesce(sum(r.credit_minor),0)::text AS credit'):''))).first() as Record<string,string>|undefined;
 if(!totals)throw new Error('Return report totals invariant');
 if(anchor){if(!validReportDate(anchor[0]))throw invalid('cursor','Refresh the report to continue.');q.whereRaw('(r.business_date < ?::date OR (r.business_date = ?::date AND r.id > ?::uuid))',[anchor[0],anchor[0],anchor[1]]);}
 const rows=await q.select('r.id','r.number','r.location_id',tx.raw("r.original_invoice_snapshot->>'supplierName' AS party"),tx.raw("r.original_invoice_snapshot->>'invoiceDisplay' AS original"),tx.raw('r.business_date::text AS date'),...(cost?[tx.raw(amount+'::text AS amount'),...(sku?[]:[tx.raw('r.refund_minor::text AS refund'),tx.raw('r.credit_minor::text AS credit')])]:[])).orderBy('r.business_date','desc').orderBy('r.id').limit(limit+1) as Row[],page=rows.slice(0,limit),last=page.at(-1);
 return {rows:page.map(r=>({id:r.id,reference:String(r.number),original:r.original,supplier:r.party,location:allowed.get(r.location_id)!.name,date:r.date,...(cost?{amount:r.amount,...(sku?{}:{refund:r.refund,credit:r.credit})}:{})})),totals,amountMeaning:cost?(sku?'MATCHING_LINES':'POSTED_RETURN'):null,nextAnchor:rows.length>limit&&last?[last.date,last.id] as [string,string]:undefined};
}
