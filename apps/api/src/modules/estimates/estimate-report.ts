import type {AuthorizedIdentity,Tx} from '../identity/public.ts';
import {invalid,id} from '../identity/public.ts';
import {reportLocationSelection} from '../locations/public.ts';
import {validReportDate,validReportRange,validReportPage} from '../../platform/report-input.ts';
function validate(from:string,to:string,limit:number){if(!validReportRange(from,to))throw invalid('to','Choose a date range of up to 366 days.');if(!validReportPage(limit))throw invalid('limit','Choose up to 50 records per page.');}

type Row={id:string;number:string;branch_id:string;customer:string;date:string;state:string;amount:string};
export async function estimateReport(tx:Tx,a:AuthorizedIdentity,refs:readonly string[],input:{from:string;to:string;customerId?:string;skuId?:string;status?:string},limit:number,anchor?:readonly [string,string]){
 const allowed=await reportLocationSelection(tx,a,'reports.estimate.view',refs,true);validate(input.from,input.to,limit);
 const customer=input.customerId===undefined?undefined:id(input.customerId,'customerId'),sku=input.skuId===undefined?undefined:id(input.skuId,'skuId');
 const q=tx('estimates_document as e').whereIn('e.branch_id',[...refs]).whereBetween('e.estimate_date',[input.from,input.to]);
 if(customer)q.where('e.customer_id',customer);
 if(input.status!==undefined){if(input.status!=='OPEN'&&input.status!=='CONVERTED')throw invalid('status','Choose an estimate status.');q.where('e.state',input.status);}
 if(sku)q.join(tx('estimates_line').where('sku_id',sku).groupBy('estimate_id','revision').select('estimate_id','revision',tx.raw('sum(line_total_minor)::text AS amount')).as('matching'),function(){this.on('matching.estimate_id','=','e.id').andOn(tx.raw("matching.revision=CASE WHEN e.state='CONVERTED' THEN e.version-1 ELSE e.version END"));});
 const amount=sku?'matching.amount::numeric':'e.total_minor';
 const totals=await q.clone().select(tx.raw("count(*)::text AS total,count(*) FILTER (WHERE e.state='OPEN')::text AS open,count(*) FILTER (WHERE e.state='CONVERTED')::text AS converted,coalesce(sum("+amount+") FILTER (WHERE e.state='OPEN'),0)::text AS open_amount,coalesce(sum("+amount+") FILTER (WHERE e.state='CONVERTED'),0)::text AS converted_amount")).first() as Record<string,string>|undefined;
 if(!totals)throw new Error('Estimate report totals invariant');
 if(anchor){if(!validReportDate(anchor[0]))throw invalid('cursor','Refresh the report to continue.');q.whereRaw('(e.estimate_date < ?::date OR (e.estimate_date = ?::date AND e.id > ?::uuid))',[anchor[0],anchor[0],anchor[1]]);}
 const rows=await q.select('e.id','e.number','e.branch_id','e.state',tx.raw("e.customer_snapshot->>'name' AS customer"),tx.raw('e.estimate_date::text AS date'),tx.raw(amount+'::text AS amount')).orderBy('e.estimate_date','desc').orderBy('e.id').limit(limit+1) as Row[],page=rows.slice(0,limit),last=page.at(-1);
 return {rows:page.map(r=>({id:r.id,reference:'EST-'+r.number,customer:r.customer,location:allowed.get(r.branch_id)!.name,date:r.date,state:r.state,amount:r.amount})),totals,amountMeaning:sku?'MATCHING_LINES':'ESTIMATE_VALUE',nextAnchor:rows.length>limit&&last?[last.date,last.id] as [string,string]:undefined};
}
