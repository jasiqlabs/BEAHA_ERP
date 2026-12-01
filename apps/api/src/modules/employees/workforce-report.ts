import type {AuthorizedIdentity,Tx} from '../identity/public.ts';
import {invalid,denied,requireActions} from '../identity/public.ts';
import {reportLocationSelection} from '../locations/public.ts';
import {validReportPage} from '../../platform/report-input.ts';
import {attendanceCurrentReportProfiles} from './public.ts';
/** Current eligible primary workplace; never count an association or employee-day. */
export async function workforceReport(tx:Tx,a:AuthorizedIdentity,refs:readonly string[],limit:number,anchor?:readonly [string,string]){
 const action='reports.workforce.view';requireActions(a,action);
 const locations=await reportLocationSelection(tx,a,action,refs,false);
 if(!validReportPage(limit))throw invalid('limit','Choose up to 50 records per page.');
 if(anchor&&(!refs.includes(anchor[0])||anchor[0]!==anchor[1]))throw denied();
 const profiles=attendanceCurrentReportProfiles(tx,a,refs,action);
 const grouped=tx.from(profiles.as('p')).groupBy('p.branch_id').select('p.branch_id as location_id',tx.raw('count(DISTINCT p.id)::text AS count'));
 const totals=await tx.from(grouped.clone().as('g')).select(tx.raw('coalesce(sum(g.count::numeric),0)::text AS total')).first() as {total:string}|undefined;
 if(!totals)throw new Error('Workforce totals invariant');
 const query=tx.from(grouped.as('g')).select('g.location_id','g.count');
 if(anchor)query.where('g.location_id','>',anchor[0]);
 const rows=await query.orderBy('g.location_id').limit(limit+1) as {location_id:string;count:string}[];
 const page=rows.slice(0,limit),last=page.at(-1);
 return {rows:page.map(row=>({id:row.location_id,location:locations.get(row.location_id)!.name,count:row.count})),totals,nextAnchor:rows.length>limit&&last?[last.location_id,last.location_id] as [string,string]:undefined};
}
