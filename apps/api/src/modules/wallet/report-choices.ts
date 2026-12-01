import type {AuthorizedIdentity,Tx} from '../identity/public.ts';
import {denied,invalid} from '../identity/public.ts';
import {reportLocationSelection} from '../locations/public.ts';
import {validReportRange} from '../../platform/report-input.ts';
export async function walletReportChoices(tx:Tx,a:AuthorizedIdentity,key:string,field:string,refs:readonly string[],range:{from:string;to:string}){
 if(!["WALLET"].includes(key))throw denied();
 await reportLocationSelection(tx,a,'reports.'+key.toLowerCase()+'.view',refs,true);
 if(!validReportRange(range.from,range.to))throw invalid('to','Choose a valid report period.');
 if(field!=='customerId')throw denied();return {query:tx('wallet_entry as d').whereIn('d.location_id',[...refs]).whereRaw("d.occurred_at >= (?::date::timestamp AT TIME ZONE 'Asia/Kolkata')",[range.from]).whereRaw("d.occurred_at < ((?::date+1)::timestamp AT TIME ZONE 'Asia/Kolkata')",[range.to]).select('d.customer_id as id',tx.raw('NULL::text AS label'))};
}
