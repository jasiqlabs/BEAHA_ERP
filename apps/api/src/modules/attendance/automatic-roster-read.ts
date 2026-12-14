import type {Tx} from '../identity/public.ts';
export type CalendarRow={employee_id:string;branch_id:string;business_date:string;scheduled:boolean|null;start_time:string|null};
/** Call only with previously authorized employee IDs, workplace and bounded dates. No private salary data. */
export async function automaticCalendarRows(tx:Tx,branchId:string,ids:readonly string[],from:string,to:string):Promise<CalendarRow[]>{
 if(!ids.length)return [];
 if(ids.length>50||from>to||(Date.parse(to)-Date.parse(from))/86400000>30)throw new Error('Invalid automatic calendar scope');
 const result=await tx.raw(`SELECT e.id AS employee_id,c.branch_id,to_char(d.day,'YYYY-MM-DD') AS business_date,c.scheduled,c.start_time
 FROM unnest(?::uuid[]) AS e(id) CROSS JOIN generate_series(?::date,?::date,interval '1 day') AS d(day)
 CROSS JOIN LATERAL attendance_calendar_day(e.id,d.day::date,?::uuid) c`,[[...ids],from,to,branchId]);
 return result.rows as CalendarRow[];
}
export async function automaticCalendarRow(tx:Tx,branchId:string,id:string,date:string){return (await automaticCalendarRows(tx,branchId,[id],date,date))[0];}
