import {ApiFault} from '../../platform/http-fault.ts';
import {IdentityAuthService,requireActions,requireAdminKeys,id,invalid,denied,pageInput,cursorBinding,decodeCursor,encodeCursor,searchText,prefixPattern} from '../identity/public.ts';
import type {Tx,AuthorizedIdentity} from '../identity/public.ts';
import {attendanceReportBranches,attendanceReportBranch,reportLocationSelection} from '../locations/public.ts';
import {attendanceOwnHistoryEmployee,attendanceOwnHistoryLabels,attendanceCurrentReportProfiles,attendanceReportNames,attendanceReportChoiceNames,attendanceHistoricalScheduleProfiles} from '../employees/public.ts';
import {validReportRange,validReportPage} from '../../platform/report-input.ts';
import {AttendanceInputError} from './attendance-input.ts';
import {localBusinessDate} from './attendance-mark-policy.ts';
import {historyRange,reportBranches,reportStatus,attendanceStatus,ATTENDANCE_STATUS_SQL} from './attendance-history-policy.ts';
import type {AttendanceStatus} from './attendance-history-policy.ts';
import {AttendancePrivateImages,ImageFault} from './attendance-private-image.ts';
const OWN='attendance.own.history',VIEW='attendance.records.view',PHOTO='attendance.records.selfie_view';
type Request={token:unknown};
type Fact={employee_id:string;branch_id:string|null;business_date:string;mark_id:string|null;marked_at:Date|string|null;clocked_out_at:Date|string|null;clock_out_geofence_result:'NOT_REQUIRED'|'WITHIN_RADIUS'|null;scheduled:boolean|null;work_start:string|null;geofence_result:'NOT_REQUIRED'|'WITHIN_RADIUS'|null;status:AttendanceStatus;branch_name?:string};
type Photo={id:string;employee_id:string;branch_id:string;storage_ref:string;sha256:Buffer;byte_size:number;content_type:'image/jpeg'|'image/png'};
function parsed<T>(fn:()=>T):T{try{return fn();}catch(e){if(e instanceof AttendanceInputError)throw invalid(e.field,e.message);throw e;}}
async function today(tx:Tx){const r=await tx.raw('SELECT clock_timestamp() AS instant');return localBusinessDate(r.rows[0].instant as Date);}
function view(row:Fact,day:string,branchName:string|null,employeeName:string,allowPhoto:boolean){
 const status=attendanceStatus(row.mark_id!==null,row.scheduled,row.business_date,day);
 if(status!==row.status)throw new Error('Attendance report status mismatch');
 if((row.clocked_out_at!==null)!==(row.clock_out_geofence_result!==null)||(row.clocked_out_at!==null&&(!row.marked_at||new Date(row.clocked_out_at).getTime()<new Date(row.marked_at).getTime())))throw new Error('Attendance event history mismatch');
 return {markId:row.mark_id,employeeName,branchName,businessDate:row.business_date,status,
  scheduled:row.scheduled,workStart:row.work_start,markedAt:row.marked_at?new Date(row.marked_at).toISOString():null,
  geofenceResult:row.geofence_result,photoAvailable:allowPhoto&&row.mark_id!==null,clockedOutAt:row.clocked_out_at?new Date(row.clocked_out_at).toISOString():null,clockOutGeofenceResult:row.clock_out_geofence_result,clockOutPhotoAvailable:allowPhoto&&row.clocked_out_at!==null};
}
function photoUnavailable(){return new ApiFault(404,{code:'SELFIE_UNAVAILABLE',message:'The requested image is unavailable.'});}
function boundedCount(value:unknown){const n=Number(value);if(!Number.isSafeInteger(n)||n<0)throw new Error('Invalid attendance count');return n;}
/** Bounded owner report projection for authorized, current transaction actors. No file bytes or storage references. */
/** Shared attendance facts; actual historical mark overrides roster everywhere. */
function attendanceFacts(scope:ReturnType<typeof attendanceReportBranches>,current:ReturnType<typeof attendanceCurrentReportProfiles>,historical:ReturnType<typeof attendanceHistoricalScheduleProfiles>,range:{from:string;to:string},day:string){
 const permitted=scope.toSQL(),profiles=current.toSQL(),candidates=historical.toSQL();
 return {sql:`
    WITH permitted_branches AS (${permitted.sql}),current_profiles AS (${profiles.sql}),historical_profiles AS (${candidates.sql}),
    automatic_dates AS (
     SELECT b.id AS branch_id,d.day::date AS business_date FROM permitted_branches b
     CROSS JOIN generate_series(?::date,?::date,interval '1 day') AS d(day)
     JOIN LATERAL (SELECT q.automatic_roster FROM attendance_payroll_policy q WHERE q.branch_id=b.id AND q.period_start=date_trunc('month',d.day)::date ORDER BY q.version DESC LIMIT 1) p ON p.automatic_roster
    ),automatic_facts AS (
     SELECT p.id AS employee_id,p.branch_id,d.business_date,c.scheduled,c.start_time
     FROM automatic_dates d JOIN historical_profiles p ON p.branch_id=d.branch_id
     CROSS JOIN LATERAL attendance_calendar_day(p.id,d.business_date,p.branch_id) c
     WHERE NOT EXISTS(SELECT 1 FROM attendance_mark m WHERE m.employee_id=p.id AND m.business_date=d.business_date)
       AND NOT EXISTS(SELECT 1 FROM attendance_roster r WHERE r.employee_id=p.id AND r.business_date=d.business_date)
    ),facts AS (
      SELECT m.employee_id,m.branch_id,m.business_date,m.id AS mark_id,m.captured_at AS marked_at,m.roster_scheduled AS scheduled,
       m.work_start_snapshot AS work_start,m.geofence_result,o.captured_at AS clocked_out_at,o.geofence_result AS clock_out_geofence_result
      FROM attendance_mark m JOIN permitted_branches b ON b.id=m.branch_id LEFT JOIN attendance_clock_out o ON o.mark_id=m.id WHERE m.business_date BETWEEN ?::date AND ?::date
      UNION ALL
      SELECT r.employee_id,r.branch_id,r.business_date,NULL::uuid,NULL::timestamptz,r.scheduled,r.start_time,NULL::text,NULL::timestamptz,NULL::text
      FROM attendance_roster r JOIN permitted_branches b ON b.id=r.branch_id WHERE r.business_date BETWEEN ?::date AND ?::date
       AND NOT EXISTS(SELECT 1 FROM attendance_mark m WHERE m.employee_id=r.employee_id AND m.business_date=r.business_date)
      UNION ALL
      SELECT c.employee_id,c.branch_id,c.business_date,NULL::uuid,NULL::timestamptz,c.scheduled,c.start_time,NULL::text,NULL::timestamptz,NULL::text FROM automatic_facts c
      UNION ALL
      SELECT p.id,p.branch_id,?::date,NULL::uuid,NULL::timestamptz,NULL::boolean,NULL::time,NULL::text,NULL::timestamptz,NULL::text
      FROM current_profiles p WHERE ?::date BETWEEN ?::date AND ?::date
       AND NOT EXISTS(SELECT 1 FROM attendance_mark m WHERE m.employee_id=p.id AND m.business_date=?::date)
       AND NOT EXISTS(SELECT 1 FROM attendance_roster r WHERE r.employee_id=p.id AND r.business_date=?::date)
       AND NOT EXISTS(SELECT 1 FROM automatic_facts c WHERE c.employee_id=p.id AND c.business_date=?::date)
    ),projected AS (
     SELECT f.*, ${ATTENDANCE_STATUS_SQL} AS status FROM facts f
    )`,bindings:[...permitted.bindings,...profiles.bindings,...candidates.bindings,range.from,range.to,range.from,range.to,range.from,range.to,day,day,range.from,range.to,day,day,day,day,day]};
}

export async function attendanceScopedReport(tx:Tx,a:AuthorizedIdentity,input:unknown,env:Readonly<Record<string,string|undefined>>){
 requireActions(a,VIEW);
 const {q,limit,cursor}=pageInput(input,['branchIds','from','to','status','employeeId']);const keys=requireAdminKeys(env);
 const branchIds=parsed(()=>reportBranches(q.branchIds)),status=parsed(()=>reportStatus(q.status)),employeeId=q.employeeId===undefined?undefined:id(q.employeeId,'employeeId');
   const day=await today(tx),range=parsed(()=>historyRange(q.from,q.to,day)),scope=attendanceReportBranches(tx,a,VIEW);
   if(branchIds){scope.whereIn('l.id',branchIds);const authorized=await scope.clone();if(authorized.length!==branchIds.length)throw denied();}
   const binding=cursorBinding(keys.cursor,a,'attendance-records',{...range,branchIds:branchIds??null,status:status??null,limit,...(employeeId?{employeeId}:{})}),anchor=decodeCursor(keys.cursor,binding,cursor);
   const current=attendanceCurrentReportProfiles(tx,a,branchIds);
   const facts=attendanceFacts(scope,current,attendanceHistoricalScheduleProfiles(tx,a,scope,VIEW,employeeId),range,day);
   const result=await tx.raw(`
    ${facts.sql}, employee_filtered AS (SELECT * FROM projected WHERE (?::uuid IS NULL OR employee_id=?::uuid)),summary AS (
     SELECT count(*) FILTER (WHERE status='PRESENT') AS present,count(*) FILTER (WHERE status='ABSENT') AS absent,
      count(*) FILTER (WHERE status='NOT_MARKED') AS not_marked,count(*) FILTER (WHERE status='UNKNOWN') AS unknown FROM employee_filtered
    ),page_rows AS (
     SELECT p.employee_id,p.branch_id,to_char(p.business_date,'YYYY-MM-DD') AS business_date,p.mark_id,p.marked_at,p.scheduled,p.work_start,p.geofence_result,p.clocked_out_at,p.clock_out_geofence_result,p.status,b.name AS branch_name
     FROM employee_filtered p JOIN permitted_branches b ON b.id=p.branch_id
     WHERE (?::text IS NULL OR p.status=?::text)
      AND (?::date IS NULL OR p.business_date<?::date OR (p.business_date=?::date AND p.employee_id>?::uuid))
     ORDER BY p.business_date DESC,p.employee_id ASC LIMIT ?
    )
    SELECT summary.*,coalesce((SELECT json_agg(page_rows ORDER BY business_date DESC,employee_id ASC) FROM page_rows),'[]'::json) AS items FROM summary
   `,[...facts.bindings,employeeId??null,employeeId??null,status??null,status??null,anchor?.[0]??null,anchor?.[0]??null,anchor?.[0]??null,anchor?.[1]??null,limit+1]);
   const summary=result.rows[0] as {present:unknown;absent:unknown;not_marked:unknown;unknown:unknown;items:Fact[]},page=summary.items.slice(0,limit),last=page.at(-1);
   const names=await attendanceReportNames(tx,a,page.map(x=>x.employee_id)),allowPhoto=a.actions.includes(PHOTO);
   return {today:day,counts:{present:boundedCount(summary.present),absent:boundedCount(summary.absent),notMarked:boundedCount(summary.not_marked),unknown:boundedCount(summary.unknown)},
    items:page.map(row=>{const name=names.get(row.employee_id);if(!name||!row.branch_name)throw new Error('Attendance record label unavailable');return view(row,day,row.branch_name,name,allowPhoto);}),
    nextCursor:summary.items.length>limit&&last?encodeCursor(keys.cursor,binding,[last.business_date,last.employee_id]):null};
}
export class AttendanceHistoryService{
 private readonly auth:IdentityAuthService;private readonly env:Readonly<Record<string,string|undefined>>;private readonly images:AttendancePrivateImages;
 constructor(auth:IdentityAuthService,env:Readonly<Record<string,string|undefined>>,images:AttendancePrivateImages){this.auth=auth;this.env=env;this.images=images;}
 async own(req:Request,input:unknown){
  const {q,limit,cursor}=pageInput(input,['from','to']);const keys=requireAdminKeys(this.env);
  return this.auth.authorize(req.token,{actions:['employees.portal.access',OWN],interactive:true},async(tx,a)=>{
   const emp=await attendanceOwnHistoryEmployee(tx,a),day=await today(tx),range=parsed(()=>historyRange(q.from,q.to,day));
   const binding=cursorBinding(keys.cursor,a,'attendance-own-history',{...range,limit}),anchor=decodeCursor(keys.cursor,binding,cursor);
   if(anchor&&anchor[1]!==emp.id)throw invalid('cursor','Refresh attendance history.');
   const rows=await tx.raw(`
    WITH facts AS (
     SELECT ?::uuid AS employee_id,coalesce(m.branch_id,r.branch_id,c.branch_id) AS branch_id,d.day::date AS business_date,
      m.id AS mark_id,m.captured_at AS marked_at,CASE WHEN m.id IS NOT NULL THEN m.roster_scheduled WHEN r.employee_id IS NOT NULL THEN r.scheduled ELSE c.scheduled END AS scheduled,
      CASE WHEN m.id IS NOT NULL THEN m.work_start_snapshot WHEN r.employee_id IS NOT NULL THEN r.start_time ELSE c.start_time END AS work_start,m.geofence_result,o.captured_at AS clocked_out_at,o.geofence_result AS clock_out_geofence_result
     FROM generate_series(?::date,?::date,interval '1 day') AS d(day)
     LEFT JOIN attendance_mark m ON m.employee_id=?::uuid AND m.business_date=d.day::date
     LEFT JOIN attendance_roster r ON r.employee_id=?::uuid AND r.business_date=d.day::date
     LEFT JOIN attendance_clock_out o ON o.mark_id=m.id
     LEFT JOIN LATERAL attendance_calendar_day(?::uuid,d.day::date,NULL::uuid) c ON m.id IS NULL AND r.employee_id IS NULL
    )
    SELECT f.employee_id,f.branch_id,to_char(f.business_date,'YYYY-MM-DD') AS business_date,f.mark_id,f.marked_at,f.scheduled,f.work_start,f.geofence_result,f.clocked_out_at,f.clock_out_geofence_result,
     ${ATTENDANCE_STATUS_SQL} AS status
    FROM facts f WHERE (?::date IS NULL OR f.business_date<?::date) ORDER BY f.business_date DESC LIMIT ?
   `,[emp.id,range.from,range.to,emp.id,emp.id,emp.id,day,day,anchor?.[0]??null,anchor?.[0]??null,limit+1]);
   const page=(rows.rows as Fact[]).slice(0,limit),names=await attendanceOwnHistoryLabels(tx,a,page.flatMap(x=>x.branch_id?[x.branch_id]:[])),last=page.at(-1);
   return {today:day,employeeName:emp.employeeName,items:page.map(row=>{const v=view(row,day,row.branch_id?names.get(row.branch_id)??null:null,emp.employeeName,false);return {...v,markId:null,photoAvailable:false,clockOutPhotoAvailable:false};}),nextCursor:rows.rows.length>limit&&last?encodeCursor(keys.cursor,binding,[last.business_date,emp.id]):null};
  });
 }
 async branches(req:Request,input:unknown){
  const {q,limit,cursor}=pageInput(input,['search']);const search=searchText(q.search),keys=requireAdminKeys(this.env);
  return this.auth.authorize(req.token,{actions:[VIEW],interactive:true},async(tx,a)=>{
   const query=attendanceReportBranches(tx,a,VIEW),binding=cursorBinding(keys.cursor,a,'attendance-report-branches',{search,limit}),anchor=decodeCursor(keys.cursor,binding,cursor);
   if(search)query.whereRaw("lower(l.name) LIKE lower(?) ESCAPE '!'",[prefixPattern(search)]);
   if(anchor)query.whereRaw('(lower(l.name),l.id) > (?,?::uuid)',anchor);
   const rows=await query.select(tx.raw('lower(l.name) AS name_key')).orderByRaw('lower(l.name),l.id').limit(limit+1) as {id:string;name:string;active:boolean;name_key:string}[];
   const page=rows.slice(0,limit),last=page.at(-1);return {items:page.map(({id,name,active})=>({id,name,active})),nextCursor:rows.length>limit&&last?encodeCursor(keys.cursor,binding,[last.name_key,last.id]):null};
  });
 }
 async records(req:Request,input:unknown){
  return this.auth.authorize(req.token,{actions:[VIEW],interactive:true},(tx,a)=>attendanceScopedReport(tx,a,input,this.env));
 }
 private async photoMetadata(tx:Tx,a:AuthorizedIdentity,markId:string,clockOut=false):Promise<Photo>{
  const q=tx('attendance_mark as m');
  if(clockOut)q.join('attendance_clock_out as o','o.mark_id','m.id').join('attendance_file as f','f.id','o.photo_id');else q.join('attendance_file as f','f.id','m.photo_id');
  const row=await q
   .where('m.id',markId).whereIn('m.branch_id',attendanceReportBranches(tx,a,PHOTO).clearSelect().select('l.id')).where('f.intent',clockOut?'CLOCK_OUT':'CLOCK_IN').whereRaw(clockOut?'f.bound_at = o.captured_at AND f.clock_out_mark_id=m.id':'f.bound_at = m.captured_at').whereNull('f.delete_claimed_at').whereNull('f.deleted_at')
   .select('m.id','m.employee_id','m.branch_id','f.storage_ref','f.sha256','f.byte_size','f.content_type').first() as Photo|undefined;
  if(!row)throw photoUnavailable();
  try{await attendanceReportBranch(tx,a,row.branch_id,PHOTO);}catch(e){if(e instanceof ApiFault&&[403,404].includes(e.status))throw photoUnavailable();throw e;}
  return row;
 }
 async selfie(req:Request,value:unknown,clockOut=false){
  const markId=id(value,'record');const actions=[VIEW,PHOTO];
  const metadata=await this.auth.authorize(req.token,{actions,interactive:true},(tx,a)=>this.photoMetadata(tx,a,markId,clockOut));
  let bytes:Buffer;try{bytes=await this.images.read(metadata.storage_ref,metadata.byte_size,metadata.sha256);}catch(e){if(e instanceof ImageFault)throw photoUnavailable();throw e;}
  // Reauthorize immediately before returning private bytes after storage I/O.
  await this.auth.authorize(req.token,{actions,interactive:true},async(tx,a)=>{const current=await this.photoMetadata(tx,a,markId,clockOut);if(current.storage_ref!==metadata.storage_ref||!current.sha256.equals(metadata.sha256))throw photoUnavailable();});
  return {bytes,contentType:metadata.content_type};
 }
}

/** Central report uses the same facts as local attendance, with totals filtered
 * by both employee and status; no geofence, photo, or private file data returned. */
export async function attendanceCentralReport(tx:Tx,a:AuthorizedIdentity,refs:readonly string[],input:{from:string;to:string;employeeId?:string;status?:string},limit:number,anchor?:readonly [string,string]){
 const action='reports.attendance.view' as const;
 await reportLocationSelection(tx,a,action,refs,false);
 const day=await today(tx),range={from:input.from,to:input.to};
 if(!validReportRange(range.from,range.to)||range.to>day)throw invalid('to','Choose a date range of up to 366 days ending today or earlier.');
 if(!validReportPage(limit))throw invalid('limit','Choose up to 50 records per page.');
 const employee=input.employeeId===undefined?undefined:id(input.employeeId,'employeeId'),status=parsed(()=>reportStatus(input.status));
 const scope=attendanceReportBranches(tx,a,action).whereIn('l.id',[...refs]),current=attendanceCurrentReportProfiles(tx,a,refs,action),facts=attendanceFacts(scope,current,attendanceHistoricalScheduleProfiles(tx,a,scope,action,employee),range,day);
 const result=await tx.raw(`
  ${facts.sql}, filtered AS (
   SELECT p.* FROM projected p WHERE (?::uuid IS NULL OR p.employee_id=?::uuid) AND (?::text IS NULL OR p.status=?::text)
  ),summary AS (
   SELECT count(*)::text AS total,count(*) FILTER (WHERE status='PRESENT')::text AS present,count(*) FILTER (WHERE status='ABSENT')::text AS absent,count(*) FILTER (WHERE status='NOT_MARKED')::text AS not_marked,count(*) FILTER (WHERE status='UNKNOWN')::text AS unknown FROM filtered
  ),page_rows AS (
   SELECT p.employee_id,p.branch_id,to_char(p.business_date,'YYYY-MM-DD') AS business_date,p.marked_at,p.clocked_out_at,p.status,b.name AS branch_name
   FROM filtered p JOIN permitted_branches b ON b.id=p.branch_id
   WHERE (?::date IS NULL OR p.business_date<?::date OR (p.business_date=?::date AND p.employee_id>?::uuid))
   ORDER BY p.business_date DESC,p.employee_id ASC LIMIT ?
  )
  SELECT summary.*,coalesce((SELECT json_agg(page_rows ORDER BY business_date DESC,employee_id ASC) FROM page_rows),'[]'::json) AS items FROM summary
 `,[...facts.bindings,employee??null,employee??null,status??null,status??null,anchor?.[0]??null,anchor?.[0]??null,anchor?.[0]??null,anchor?.[1]??null,limit+1]);
 const row=result.rows[0] as {total:string;present:string;absent:string;not_marked:string;unknown:string;items:Pick<Fact,'employee_id'|'branch_name'|'business_date'|'marked_at'|'clocked_out_at'|'status'>[]}|undefined;
 if(!row||!Array.isArray(row.items))throw new Error('Attendance central report invariant');
 const page=row.items.slice(0,limit),last=page.at(-1),names=await attendanceReportNames(tx,a,page.map(x=>x.employee_id),action);
 return {rows:page.map(x=>{const name=names.get(x.employee_id);if(!name||!x.branch_name)throw new Error('Attendance report label unavailable');return {id:x.employee_id,employee:name,location:x.branch_name,date:x.business_date,status:x.status,markedAt:x.marked_at?new Date(x.marked_at).toISOString():null,clockedOutAt:x.clocked_out_at?new Date(x.clocked_out_at).toISOString():null};}),totals:{total:row.total,present:row.present,absent:row.absent,notMarked:row.not_marked,unknown:row.unknown},nextAnchor:row.items.length>limit&&last?[last.business_date,last.employee_id] as [string,string]:undefined};
}

export async function attendanceReportChoices(tx:Tx,a:AuthorizedIdentity,key:string,field:string,refs:readonly string[],range:{from:string;to:string}){
 if(key!=='ATTENDANCE'||field!=='employeeId')throw denied();
 const action='reports.attendance.view' as const;await reportLocationSelection(tx,a,action,refs,false);
 const day=await today(tx);if(!validReportRange(range.from,range.to)||range.to>day)throw invalid('to','Choose a date range ending today or earlier.');
 const scope=attendanceReportBranches(tx,a,action).whereIn('l.id',[...refs]),current=attendanceCurrentReportProfiles(tx,a,refs,action),facts=attendanceFacts(scope,current,attendanceHistoricalScheduleProfiles(tx,a,scope,action),range,day);
 const ids=tx.from(tx.raw('('+facts.sql+' SELECT DISTINCT employee_id AS id FROM projected) AS facts',facts.bindings)).select('facts.id');
 return {query:attendanceReportChoiceNames(tx,a,ids)};
}
