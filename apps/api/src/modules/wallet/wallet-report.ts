import type {AuthorizedIdentity,Tx} from '../identity/public.ts';
import {invalid,id} from '../identity/public.ts';
import {reportLocationSelection} from '../locations/public.ts';
import {walletReportNames} from '../customers/public.ts';
import {validReportRange,validReportPage} from '../../platform/report-input.ts';
type Row={id:string;location_id:string;customer_id:string;kind:'CREDIT'|'DEBIT';amount_minor:string;source_kind:'MANUAL_CREDIT'|'SALE_DEBIT'|'RETURN_CREDIT';reference_display:string|null;occurred_at:Date;anchor:string};
const labels={MANUAL_CREDIT:'Manual credit',SALE_DEBIT:'Sale debit',RETURN_CREDIT:'Return credit'} as const;
export async function walletReport(tx:Tx,a:AuthorizedIdentity,refs:readonly string[],input:{from:string;to:string;customerId?:string},limit:number,anchor?:readonly [string,string]){
 const allowed=await reportLocationSelection(tx,a,'reports.wallet.view',refs,true);
 if(!validReportRange(input.from,input.to))throw invalid('to','Choose a date range of up to 366 days.');if(!validReportPage(limit))throw invalid('limit','Choose up to 50 records per page.');
 const q=tx('wallet_entry as e').whereIn('e.location_id',[...refs]).whereRaw("e.occurred_at >= (?::date::timestamp AT TIME ZONE 'Asia/Kolkata')",[input.from]).whereRaw("e.occurred_at < ((?::date+1)::timestamp AT TIME ZONE 'Asia/Kolkata')",[input.to]);
 if(input.customerId!==undefined)q.where('e.customer_id',id(input.customerId,'customerId'));
 const totals=await q.clone().select(tx.raw("count(*)::text AS total,coalesce(sum(e.amount_minor) FILTER (WHERE e.kind='CREDIT'),0)::text AS credit,coalesce(sum(e.amount_minor) FILTER (WHERE e.kind='DEBIT'),0)::text AS debit,coalesce(sum(CASE WHEN e.kind='CREDIT' THEN e.amount_minor::numeric ELSE -e.amount_minor::numeric END),0)::text AS net")).first() as Record<string,string>|undefined;
 if(!totals)throw new Error('Wallet report totals invariant');
 if(anchor)q.whereRaw('(e.occurred_at,e.id) < (?::timestamptz,?::uuid)',anchor);
 const rows=await q.select('e.id','e.location_id','e.customer_id','e.kind','e.amount_minor','e.source_kind','e.reference_display','e.occurred_at',tx.raw("to_char(e.occurred_at AT TIME ZONE 'UTC','YYYY-MM-DD HH24:MI:SS.US') || '+00' AS anchor")).orderBy('e.occurred_at','desc').orderBy('e.id','desc').limit(limit+1) as Row[],page=rows.slice(0,limit),last=page.at(-1);
 const names=await walletReportNames(tx,a,page.map(r=>r.customer_id));
 return {rows:page.map(r=>({id:r.id,location:allowed.get(r.location_id)!.name,customer:names.get(r.customer_id)!,date:r.occurred_at.toISOString(),direction:r.kind,amount:String(r.amount_minor),source:labels[r.source_kind],reference:r.reference_display})),totals,amountMeaning:'SCOPED_LEDGER_FLOW',nextAnchor:rows.length>limit&&last?[last.anchor,last.id] as [string,string]:undefined};
}
