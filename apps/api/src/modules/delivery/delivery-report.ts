import type {AuthorizedIdentity,Tx} from '../identity/public.ts';
import {requireActions,denied,invalid,id,prefixPattern} from '../identity/public.ts';
import {reportLocationSelection} from '../locations/public.ts';
import {validReportDate,validReportRange,validReportPage} from '../../platform/report-input.ts';
function reportDate(v:string,field:string){if(!validReportDate(v))throw invalid(field,'Choose a valid date.');return v;}
function checkRange(from:string,to:string,limit:number){if(!validReportRange(from,to))throw invalid('to','Choose a date range of up to 366 days.');if(!validReportPage(limit))throw invalid('limit','Choose up to 50 records per page.');}

type Row={id:string;number:string;branch_id:string;customer_name:string;date:string;type_name_snapshot:string;state:string};
export async function deliveryReport(tx:Tx,a:AuthorizedIdentity,refs:readonly string[],input:{from:string;to:string;customerId?:string;deliveryType?:string;status?:string},limit:number,anchor?:readonly [string,string]){
 const allowed=await reportLocationSelection(tx,a,'reports.delivery.view',refs,true);checkRange(input.from,input.to,limit);
 const q=tx('delivery_booking as b').whereIn('b.branch_id',[...refs]).whereBetween('b.delivery_date',[input.from,input.to]);
 if(input.customerId!==undefined)q.where('b.customer_id',id(input.customerId,'customerId'));
 if(input.deliveryType!==undefined)q.where('b.type_id',id(input.deliveryType,'deliveryType'));
 if(input.status!==undefined){if(!['PENDING','DISPATCHED','DELIVERED'].includes(input.status))throw invalid('status','Choose a delivery status.');q.where('b.state',input.status);}
 const totals=await q.clone().select(tx.raw("count(*)::text AS total, count(*) FILTER (WHERE b.state='PENDING')::text AS pending, count(*) FILTER (WHERE b.state='DISPATCHED')::text AS dispatched, count(*) FILTER (WHERE b.state='DELIVERED')::text AS completed, count(*) FILTER (WHERE b.state='PENDING' AND b.delivery_date > (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Kolkata')::date)::text AS scheduled")).first() as Record<string,string>|undefined;
 if(!totals)throw new Error('Delivery report totals invariant');
 if(anchor){reportDate(anchor[0],'cursor');q.whereRaw('(b.delivery_date,b.id) < (?::date,?::uuid)',anchor);}
 const rows=await q.select('b.id','b.number','b.branch_id','b.customer_name','b.type_name_snapshot','b.state',tx.raw('b.delivery_date::text AS date')).orderBy('b.delivery_date','desc').orderBy('b.id','desc').limit(limit+1) as Row[],page=rows.slice(0,limit),last=page.at(-1);
 return {rows:page.map(r=>({id:r.id,reference:'DB-'+r.number,location:allowed.get(r.branch_id)!.name,customer:r.customer_name,date:r.date,deliveryType:r.type_name_snapshot,state:r.state})),totals,nextAnchor:rows.length>limit&&last?[last.date,last.id] as [string,string]:undefined};
}
