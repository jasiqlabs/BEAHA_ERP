import type {AuthorizedIdentity,Tx} from '../identity/public.ts';
import {denied,invalid} from '../identity/public.ts';
import {reportLocationSelection} from '../locations/public.ts';
import {validReportRange} from '../../platform/report-input.ts';
export async function deliveryReportChoices(tx:Tx,a:AuthorizedIdentity,key:string,field:string,refs:readonly string[],range:{from:string;to:string}){
 if(!["DELIVERY"].includes(key))throw denied();
 await reportLocationSelection(tx,a,'reports.'+key.toLowerCase()+'.view',refs,true);
 if(!validReportRange(range.from,range.to))throw invalid('to','Choose a valid report period.');
 const q=tx('delivery_booking as d').whereIn('d.branch_id',[...refs]).whereBetween('d.delivery_date',[range.from,range.to]);
 if(field==='customerId')return {query:q.whereNotNull('d.customer_id').select('d.customer_id as id','d.customer_name as label')};
 if(field==='deliveryType')return {query:q.select('d.type_id as id','d.type_name_snapshot as label')};throw denied();
}
