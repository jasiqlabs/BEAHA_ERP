import type {AuthorizedIdentity,Tx} from '../identity/public.ts';
import {denied,invalid} from '../identity/public.ts';
import {reportLocationSelection} from '../locations/public.ts';
import {validReportRange} from '../../platform/report-input.ts';
/** Minimal selector facts only from the same owner and authorized report locations. */
export async function estimateReportChoices(tx:Tx,a:AuthorizedIdentity,key:string,field:string,refs:readonly string[],range:{from:string;to:string}){
 if(!["ESTIMATE"].includes(key)||!['customerId','skuId'].includes(field))throw denied();
 await reportLocationSelection(tx,a,'reports.'+key.toLowerCase()+'.view',refs,true);
 if(!validReportRange(range.from,range.to))throw invalid('to','Choose a valid report period.');
 const q=tx('estimates_document as d').whereIn('d.branch_id',[...refs]);
 q.whereBetween('d.estimate_date',[range.from,range.to]);
 if(field==='skuId'){q.join('estimates_line as l',function(){this.on('l.estimate_id','=','d.id').andOn(tx.raw("l.revision=CASE WHEN d.state='CONVERTED' THEN d.version-1 ELSE d.version END"));});}
 
 if(field==='skuId')return {query:q.select(tx.raw("l.sku_id AS id"),tx.raw('NULL::text AS label'))};
 return {query:q.select('d.customer_id as id',tx.raw("d.customer_snapshot->>'name' AS label"))};
}
