import type {AuthorizedIdentity,Tx} from '../identity/public.ts';
import {denied,invalid} from '../identity/public.ts';
import {reportLocationSelection} from '../locations/public.ts';
import {validReportRange} from '../../platform/report-input.ts';
export async function complaintReportChoices(tx:Tx,a:AuthorizedIdentity,key:string,field:string,refs:readonly string[],range:{from:string;to:string}){
 if(!["COMPLAINTS"].includes(key))throw denied();
 await reportLocationSelection(tx,a,'reports.'+key.toLowerCase()+'.view',refs,true);
 if(!validReportRange(range.from,range.to))throw invalid('to','Choose a valid report period.');
 if(field!=='skuId')throw denied();return {query:tx('complaints_record as d').whereIn('d.branch_id',[...refs]).whereNotNull('d.sku_id').whereRaw("d.created_at >= (?::date::timestamp AT TIME ZONE 'Asia/Kolkata')",[range.from]).whereRaw("d.created_at < ((?::date+1)::timestamp AT TIME ZONE 'Asia/Kolkata')",[range.to]).select('d.sku_id as id',tx.raw('NULL::text AS label'))};
}
