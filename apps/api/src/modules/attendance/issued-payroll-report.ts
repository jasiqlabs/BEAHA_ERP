import type {AuthorizedIdentity,Tx} from '../identity/public.ts';
import {denied,invalid,requireActions} from '../identity/public.ts';
import {reportLocationSelection,payrollReviewBranches} from '../locations/public.ts';
import {validReportRange,validReportPage} from '../../platform/report-input.ts';
/** Only issued immutable snapshot amounts, grouped by original recorded workplace. */
export async function issuedPayrollReport(tx:Tx,a:AuthorizedIdentity,refs:readonly string[],range:{from:string;to:string},limit:number,anchor?:readonly [string,string]){
 const action='reports.issued_payroll.view';requireActions(a,action,'attendance.payroll.view');
 const locations=await reportLocationSelection(tx,a,action,refs,false);
 if(!validReportRange(range.from,range.to))throw invalid('to','Choose a valid payroll report period.');
 if(!validReportPage(limit))throw invalid('limit','Choose up to 50 records per page.');
 if(anchor&&(!refs.includes(anchor[0])||anchor[0]!==anchor[1]))throw denied();
 const authorized=payrollReviewBranches(tx,a,'attendance.payroll.view').clearSelect().select('l.id');
 const grouped=tx('attendance_payslip as p').whereIn('p.branch_id',[...refs]).whereIn('p.branch_id',authorized).whereBetween('p.period_start',[range.from,range.to]).groupBy('p.branch_id').select('p.branch_id as location_id',tx.raw('count(*)::text AS count, sum(p.gross_minor)::text AS gross, sum(p.deduction_minor)::text AS deduction, sum(p.net_minor)::text AS net'));
 const totals=await tx.from(grouped.clone().as('g')).select(tx.raw('coalesce(sum(g.count::numeric),0)::text AS total,coalesce(sum(g.gross::numeric),0)::text AS gross,coalesce(sum(g.deduction::numeric),0)::text AS deduction,coalesce(sum(g.net::numeric),0)::text AS net')).first() as Record<string,string>|undefined;
 if(!totals)throw new Error('Issued payroll totals invariant');
 const query=tx.from(grouped.as('g')).select('g.location_id','g.count','g.gross','g.deduction','g.net');
 if(anchor)query.where('g.location_id','>',anchor[0]);
 const rows=await query.orderBy('g.location_id').limit(limit+1) as {location_id:string;count:string;gross:string;deduction:string;net:string}[];
 const page=rows.slice(0,limit),last=page.at(-1);
 return {rows:page.map(row=>({id:row.location_id,location:locations.get(row.location_id)!.name,count:row.count,gross:row.gross,deduction:row.deduction,net:row.net})),totals,nextAnchor:rows.length>limit&&last?[last.location_id,last.location_id] as [string,string]:undefined};
}
