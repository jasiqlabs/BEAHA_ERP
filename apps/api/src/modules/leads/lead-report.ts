import type {AuthorizedIdentity,Tx} from '../identity/public.ts';
import {requireActions,denied,invalid,id,prefixPattern} from '../identity/public.ts';
import {reportLocationSelection} from '../locations/public.ts';
import {validReportDate,validReportRange,validReportPage} from '../../platform/report-input.ts';
import {LEAD_STATES} from './lead-input.ts';
function reportDate(v:string,field:string){if(!validReportDate(v))throw invalid(field,'Choose a valid date.');return v;}
function checkRange(from:string,to:string,limit:number){if(!validReportRange(from,to))throw invalid('to','Choose a date range of up to 366 days.');if(!validReportPage(limit))throw invalid('limit','Choose up to 50 records per page.');}

type Row={id:string;branch_id:string;customer_name:string;date:string;interest_label_snapshot:string;assigned_name_snapshot:string|null;status:string;followup_at:Date|null};
export async function leadReport(tx:Tx,a:AuthorizedIdentity,refs:readonly string[],input:{from:string;to:string;employeeId?:string;product?:string;status?:string},limit:number,anchor?:readonly [string,string]){
 const allowed=await reportLocationSelection(tx,a,'reports.leads.view',refs,true);checkRange(input.from,input.to,limit);
 const q=tx('leads_inquiry as i').whereIn('i.branch_id',[...refs]).whereBetween('i.inquiry_date',[input.from,input.to]);
 if(input.employeeId!==undefined)q.where('i.assigned_employee_id',id(input.employeeId,'employeeId'));
 if(input.product!==undefined){if(typeof input.product!=='string'||!input.product.trim()||[...input.product].length>120||/[\u0000-\u001f\u007f-\u009f\p{Surrogate}]/u.test(input.product))throw invalid('product','Choose a valid product filter.');q.whereRaw("lower(i.interest_label_snapshot) LIKE lower(?) ESCAPE '!'",[prefixPattern(input.product.trim())]);}
 if(input.status!==undefined){if(!LEAD_STATES.some(s=>s===input.status))throw invalid('status','Choose a valid inquiry status.');q.where('i.status',input.status);}
 const totals=await q.clone().select(tx.raw("count(*)::text AS total, count(*) FILTER (WHERE i.status='NEW')::text AS new, count(*) FILTER (WHERE i.status='IN_PROGRESS')::text AS in_progress, count(*) FILTER (WHERE i.status='FOLLOW_UP_SCHEDULED')::text AS follow_up_scheduled, count(*) FILTER (WHERE i.status='CONVERTED')::text AS converted, count(*) FILTER (WHERE i.status='LOST')::text AS lost")).first() as Record<string,string>|undefined;
 if(!totals)throw new Error('Lead report totals invariant');
 if(anchor){reportDate(anchor[0],'cursor');q.whereRaw('(i.inquiry_date < ?::date OR (i.inquiry_date = ?::date AND i.id > ?::uuid))',[anchor[0],anchor[0],anchor[1]]);}
 const rows=await q.select('i.id','i.branch_id','i.customer_name','i.interest_label_snapshot','i.assigned_name_snapshot','i.status','i.followup_at',tx.raw('i.inquiry_date::text AS date')).orderBy('i.inquiry_date','desc').orderBy('i.id').limit(limit+1) as Row[],page=rows.slice(0,limit),last=page.at(-1);
 return {rows:page.map(r=>({id:r.id,location:allowed.get(r.branch_id)!.name,customer:r.customer_name,date:r.date,product:r.interest_label_snapshot,assignee:r.assigned_name_snapshot,status:r.status,followupAt:r.status==='FOLLOW_UP_SCHEDULED'&&r.followup_at?r.followup_at.toISOString():null})),totals,nextAnchor:rows.length>limit&&last?[last.date,last.id] as [string,string]:undefined};
}
