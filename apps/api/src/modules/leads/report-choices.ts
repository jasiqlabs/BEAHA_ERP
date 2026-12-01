import type {AuthorizedIdentity,Tx} from '../identity/public.ts';
import {denied,invalid} from '../identity/public.ts';
import {reportLocationSelection} from '../locations/public.ts';
import {validReportRange} from '../../platform/report-input.ts';
export async function leadReportChoices(tx:Tx,a:AuthorizedIdentity,key:string,field:string,refs:readonly string[],range:{from:string;to:string}){
 if(!["LEADS"].includes(key))throw denied();
 await reportLocationSelection(tx,a,'reports.'+key.toLowerCase()+'.view',refs,true);
 if(!validReportRange(range.from,range.to))throw invalid('to','Choose a valid report period.');
 if(field!=='employeeId')throw denied();return {query:tx('leads_inquiry as d').whereIn('d.branch_id',[...refs]).whereBetween('d.inquiry_date',[range.from,range.to]).whereNotNull('d.assigned_employee_id').select('d.assigned_employee_id as id','d.assigned_name_snapshot as label')};
}
