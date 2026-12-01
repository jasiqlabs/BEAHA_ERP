import type {AuthorizedIdentity,Tx} from '../identity/public.ts';
import {invalid,id} from '../identity/public.ts';
import {reportLocationSelection} from '../locations/public.ts';
import {validReportRange,validReportPage} from '../../platform/report-input.ts';
type ModeRow={id:string;mode:string;count:string;amount?:string};
export async function purchasePaymentReport(tx:Tx,a:AuthorizedIdentity,refs:readonly string[],input:{from:string;to:string;mode?:string;supplierId?:string},limit:number,afterMode?:string){
 await reportLocationSelection(tx,a,'reports.payment_mode.view',refs,false);
 if(!validReportRange(input.from,input.to))throw invalid('to','Choose a date range of up to 366 days.');if(!validReportPage(limit))throw invalid('limit','Choose up to 50 records per page.');
 const cost=a.actions.includes('purchases.cost_view');
 const q=tx('purchases_payment as p').join('purchases_document as d','d.id','p.document_id').where('d.state','COMPLETED').whereIn('d.location_id',[...refs]).whereRaw("p.recorded_at >= (?::date::timestamp AT TIME ZONE 'Asia/Kolkata')",[input.from]).whereRaw("p.recorded_at < ((?::date+1)::timestamp AT TIME ZONE 'Asia/Kolkata')",[input.to]);
 if(input.supplierId!==undefined)q.where('d.supplier_id',id(input.supplierId,'supplierId'));
 if(input.mode!==undefined){if(typeof input.mode!=='string'||!input.mode.trim()||[...input.mode].length>80||/[\u0000-\u001f\u007f-\u009f\p{Surrogate}]/u.test(input.mode))throw invalid('mode','Choose a recorded payment mode.');q.whereRaw("lower(p.mode_label)=lower(?)",[input.mode.trim()]);}
 const totals=await q.clone().select(tx.raw('count(*)::text AS total'+(cost?',coalesce(sum(p.amount_minor),0)::text AS amount':''))).first() as Record<string,string>|undefined;
 if(!totals)throw new Error('Payment report totals invariant');
 if(afterMode!==undefined)q.whereRaw('p.mode_label COLLATE "C" > ? COLLATE "C"',[afterMode]);
 const groups=q.groupBy('p.mode_label').select('p.mode_label as mode',tx.raw('min(p.id::text) AS id,count(*)::text AS count'));
 if(cost)groups.select(tx.raw('sum(p.amount_minor)::text AS amount'));
 const rows=await groups.orderByRaw('p.mode_label COLLATE "C"').limit(limit+1) as ModeRow[];
 return {rows:rows.map(r=>({id:r.id,direction:'PURCHASE' as const,mode:r.mode,count:r.count,...(cost?{amount:r.amount}:{})})),totals};
}
