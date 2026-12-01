import type {AuthorizedIdentity,Tx} from '../identity/public.ts';
import {invalid,id} from '../identity/public.ts';
import {reportLocationSelection} from '../locations/public.ts';
import {validReportRange,validReportPage} from '../../platform/report-input.ts';
type ModeRow={id:string;mode:string;count:string;amount?:string};
export async function salePaymentReport(tx:Tx,a:AuthorizedIdentity,refs:readonly string[],input:{from:string;to:string;mode?:string;customerId?:string},limit:number,afterMode?:string){
 await reportLocationSelection(tx,a,'reports.payment_mode.view',refs,true);
 if(!validReportRange(input.from,input.to))throw invalid('to','Choose a date range of up to 366 days.');if(!validReportPage(limit))throw invalid('limit','Choose up to 50 records per page.');
 const cost=true;
 const q=tx('sales_allocation as p').join('sales_document as d','d.id','p.sale_id').where('d.assembly_state','COMPLETED').whereIn('d.branch_id',[...refs]).whereRaw("p.recorded_at >= (?::date::timestamp AT TIME ZONE 'Asia/Kolkata')",[input.from]).whereRaw("p.recorded_at < ((?::date+1)::timestamp AT TIME ZONE 'Asia/Kolkata')",[input.to]);
 if(input.customerId!==undefined)q.where('d.customer_id',id(input.customerId,'customerId'));
 if(input.mode!==undefined){if(typeof input.mode!=='string'||!input.mode.trim()||[...input.mode].length>80||/[\u0000-\u001f\u007f-\u009f\p{Surrogate}]/u.test(input.mode))throw invalid('mode','Choose a recorded payment mode.');q.whereRaw("lower(p.mode)=lower(?)",[input.mode.trim()]);}
 const totals=await q.clone().select(tx.raw('count(*)::text AS total'+(cost?',coalesce(sum(p.amount_minor),0)::text AS amount':''))).first() as Record<string,string>|undefined;
 if(!totals)throw new Error('Payment report totals invariant');
 if(afterMode!==undefined)q.whereRaw('p.mode COLLATE "C" > ? COLLATE "C"',[afterMode]);
 const groups=q.groupBy('p.mode').select('p.mode as mode',tx.raw('min(p.id::text) AS id,count(*)::text AS count'));
 if(cost)groups.select(tx.raw('sum(p.amount_minor)::text AS amount'));
 const rows=await groups.orderByRaw('p.mode COLLATE "C"').limit(limit+1) as ModeRow[];
 return {rows:rows.map(r=>({id:r.id,direction:'SALE' as const,mode:r.mode,count:r.count,...(cost?{amount:r.amount}:{})})),totals};
}
