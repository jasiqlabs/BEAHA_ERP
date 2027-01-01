import {DirectoryControls} from '../../shared/DirectoryControls.tsx';
import type {DirectoryLimit} from '../../shared/DirectoryControls.tsx';
import {DirectoryTable,RecordStatusBadge,DirectoryRecordName,DirectoryRowAction} from '../../shared/DirectoryTable.tsx';
import {SummaryCards} from '../../shared/DirectorySummary.tsx';
import {SearchableSelect} from '../../shared/SearchableSelect.tsx';
import {useViewPreference} from '../../shared/view-preferences.tsx';
import {useActiveReadRefresh} from '../../shared/use-active-read-refresh.ts';
import {useEffect,useState} from 'react';
import type {AuthMe,LocationOption,AttendanceHistoryRow,AttendanceOwnHistoryPage,AttendanceRecordsPage,AttendanceReportBranch} from '@beaha/contracts';
import {Alert,Busy,Title,Field,Pager,notice} from '../identity/AdminShared.tsx';
import type {Notice} from '../identity/AdminShared.tsx';
import {displayBusinessDate,displayAttendanceTime} from './attendance-mark-api.ts';
import {attendanceHistoryApi,HISTORY,RECORDS,PHOTO} from './attendance-history-api.ts';
import type {Status} from './attendance-history-api.ts';
import {WorkspaceIcon} from '../../shared/WorkspaceIcon.tsx';
import {SelectDropdown} from '../../shared/SelectDropdown.tsx';
import './attendance.css';
type Props={employeeId?:string;employeeName?:string;workingLocation?:LocationOption;me:AuthMe;onNavigate:(path:string)=>void;onUnauthorized:()=>void;own:boolean};
const allowed=(me:AuthMe,a:string)=>me.deliveredActions.includes(a);
const label:Record<Status,string>={PRESENT:'Present',ABSENT:'Absent',NOT_MARKED:'Not yet marked',UNKNOWN:'Unknown'};
function scheduleText(row:AttendanceHistoryRow){
 if(row.status==='PRESENT')return 'Clock-in: '+(row.markedAt?displayAttendanceTime(row.markedAt):'Not recorded')+' · Clock-out: '+(row.clockedOutAt?displayAttendanceTime(row.clockedOutAt):'Not recorded');
 if(row.status==='ABSENT')return 'Elapsed scheduled day';
 if(row.status==='NOT_MARKED')return 'Scheduled today';
 return row.scheduled===false?'Not scheduled':'Schedule not configured';
}
function Tabs({me,onNavigate,own}:Props){
 const links=[['attendance.own.mark','Clock in / out','/attendance/mark'],[HISTORY,'My history','/attendance/history'],[RECORDS,'Attendance records','/attendance/records'],['attendance.settings.view','Workplace settings','/attendance/settings'],['attendance.roster.view','Roster','/attendance/roster']];
 return <nav className="attendance-tabs" aria-label="Attendance sections">{links.filter(([a])=>allowed(me,a)&&(!a.startsWith('attendance.own.')||allowed(me,'employees.portal.access'))).map(([action,text,path])=><button key={action} className="secondary-button" aria-current={(own?action===HISTORY:action===RECORDS)?'page':undefined} onClick={()=>onNavigate(path)}>{text}</button>)}</nav>;
}
type Filter={from:string;to:string;branches:AttendanceReportBranch[];status:Status|''};
function BranchPicker({selected,onSelected,onUnauthorized}:{selected:AttendanceReportBranch[];onSelected:(next:AttendanceReportBranch[])=>void;onUnauthorized:()=>void}){
 return <section className="workspace-card attendance-scope-card"><h2>Workplaces</h2><p className="workspace-note">{selected.length?selected.length+' selected':'All authorized workplaces'}. Historical inactive workplaces remain available when permitted.</p>
 <SearchableSelect<AttendanceReportBranch> label="Add workplace filter" value="" placeholder="Search and select workplace" disabled={selected.length>=25} load={(search,cursor)=>attendanceHistoryApi.branches({search,cursor,limit:25})} optionLabel={row=>row.name+(row.active?'':' · Inactive')} onChange={(_,row)=>{if(row&&!selected.some(x=>x.id===row.id)&&selected.length<25)onSelected([...selected,row]);}} errorMessage={e=>notice(e).message} onError={e=>{if(notice(e).status===401)onUnauthorized();}}/>
 <div className="attendance-scope-chips">{selected.map(row=><div className="attendance-selected" key={row.id}><span>{row.name}</span><button type="button" className="text-button" aria-label={'Remove '+row.name} onClick={()=>onSelected(selected.filter(x=>x.id!==row.id))}>Remove</button></div>)}</div>{selected.length>0&&<button type="button" className="text-button" onClick={()=>onSelected([])}>All authorized workplaces</button>}</section>;
}
function FilterForm({initial,own,onApply,onCancel,onUnauthorized}:{initial:Filter;own:boolean;onApply:(f:Filter)=>void;onCancel?:()=>void;onUnauthorized:()=>void}){
 const [draft,setDraft]=useState(initial),[error,setError]=useState<Notice|null>(null);
 function submit(e:React.FormEvent){e.preventDefault();if(!draft.from||!draft.to||draft.from>draft.to||(Date.parse(draft.to)-Date.parse(draft.from))/86400000>=31){setError({field:'to',message:'Choose a valid range of up to 31 calendar days.'});return;}setError(null);onApply(draft);}
 return <section className="enterprise-filter-panel attendance-inline-filter" aria-label="Attendance filters"><h2>Filter records</h2><form id="attendance-history-filter" className="attendance-filter-fields" onSubmit={submit} noValidate>
 <Field id="from" label="From" error={error}><input className="admin-input" id="from" type="date" value={draft.from} onChange={e=>setDraft({...draft,from:e.target.value})} required/></Field>
 <Field id="to" label="To" error={error}><input className="admin-input" id="to" type="date" value={draft.to} onChange={e=>setDraft({...draft,to:e.target.value})} required/></Field>
 {!own&&<SelectDropdown id="status" label="Status" value={draft.status} options={[{value:'',label:'All'},...(Object.keys(label) as Status[]).map(s=>({value:s,label:label[s]}))]} onChange={v=>setDraft({...draft,status:v as Filter['status']})}/>}</form>
 {!own&&<BranchPicker selected={draft.branches} onSelected={branches=>setDraft(x=>({...x,branches}))} onUnauthorized={onUnauthorized}/>}
 <p className="workspace-note">Select today or earlier. Missing schedules are not treated as absence.</p><div className="admin-actions"><button className="primary-button" type="submit" form="attendance-history-filter">Apply filters</button>{onCancel&&<button className="secondary-button" onClick={onCancel}>Cancel</button>}</div></section>;
}
function PrivateSelfie({row,clockOut,onClose,onUnauthorized}:{row:AttendanceHistoryRow;clockOut:boolean;onClose:()=>void;onUnauthorized:()=>void}){
 const available=clockOut?row.clockOutPhotoAvailable===true:row.photoAvailable;
 const [url,setUrl]=useState(''),[error,setError]=useState<Notice|null>(null),[busy,setBusy]=useState(true),[rev,setRev]=useState(0);
 useEffect(()=>{let live=true,objectUrl='';const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),15000);setUrl('');setError(null);setBusy(true);
 if(!row.markId||!available){setBusy(false);setError({message:'The requested image is unavailable.'});return()=>clearTimeout(timer);}
 void attendanceHistoryApi.selfie(row.markId,controller.signal,clockOut).then(blob=>{if(live){objectUrl=URL.createObjectURL(blob);setUrl(objectUrl);}}).catch(e=>{if(live){const n=notice(e);setError(n);if(n.status===401)onUnauthorized();}}).finally(()=>{clearTimeout(timer);if(live)setBusy(false);});
 return()=>{live=false;clearTimeout(timer);controller.abort();if(objectUrl)URL.revokeObjectURL(objectUrl);};},[row.markId,available,clockOut,rev]);
 useEffect(()=>{function hidden(){if(document.visibilityState==='hidden')onClose();}document.addEventListener('visibilitychange',hidden);return()=>document.removeEventListener('visibilitychange',hidden);},[onClose]);
 return <main className="workspace-content enterprise-admin attendance-content"><Title title={error?'Selfie unavailable':clockOut?'Private clock-out selfie':'Private clock-in selfie'} subtitle={error?'No private image was disclosed.':'Authorized HR viewer only'} back={onClose}/>
 {busy?<Busy/>:error?<section className="workspace-card attendance-receipt-card"><Alert value={error}/><div className="attendance-receipt-actions"><button className="secondary-button attendance-toolbar-btn" onClick={()=>setRev(v=>v+1)}><WorkspaceIcon name="refresh"/><span>Retry image</span></button><button className="primary-button attendance-toolbar-btn" onClick={onClose}><WorkspaceIcon name="close"/><span>Close</span></button></div></section>:url?<section className="workspace-card attendance-receipt-card"><div className="roster-section-head"><span className="roster-section-badge"><WorkspaceIcon name="camera"/></span><div className="attendance-receipt-title"><h2>{row.employeeName}</h2><p className="roster-section-sub">{row.branchName} · {displayBusinessDate(row.businessDate)}</p></div><RecordStatusBadge label={clockOut?'Clock-out selfie':'Clock-in selfie'} tone="neutral"/></div><div className="attendance-selfie"><img src={url} alt="Protected attendance selfie" onError={()=>{URL.revokeObjectURL(url);setUrl('');setError({message:'The requested image is unavailable.'});}}/></div><div className="roster-info-callout" role="note"><WorkspaceIcon name="info"/><span>Access to the recorded workplace and separate image permission required.</span></div><div className="attendance-receipt-actions"><button className="primary-button attendance-toolbar-btn" onClick={onClose}><WorkspaceIcon name="close"/><span>Close</span></button></div></section>:null}</main>;
}
function Detail({row,me,onBack,onUnauthorized}:{row:AttendanceHistoryRow;me:AuthMe;onBack:()=>void;onUnauthorized:()=>void}){
 const [photo,setPhoto]=useState<'in'|'out'|null>(null);const permitted=allowed(me,RECORDS)&&allowed(me,PHOTO)&&!!row.markId,permit=permitted&&row.photoAvailable,permitOut=permitted&&row.clockOutPhotoAvailable===true;
 const tone=row.status==='PRESENT'?'success':row.status==='ABSENT'?'danger':row.status==='NOT_MARKED'?'warning':'neutral';
 if(photo&&(photo==='in'?permit:permitOut))return <PrivateSelfie key={photo} row={row} clockOut={photo==='out'} onClose={()=>setPhoto(null)} onUnauthorized={onUnauthorized}/>;
 return <main className="workspace-content enterprise-admin attendance-content"><Title title={row.status==='UNKNOWN'&&row.scheduled===null?'Schedule not configured':'Attendance detail'} subtitle={row.employeeName+' · '+label[row.status]} back={onBack}/>
 <section className="workspace-card attendance-receipt-card" aria-label="Attendance detail">
  <div className="roster-section-head"><span className="roster-section-badge"><WorkspaceIcon name="user"/></span><div className="attendance-receipt-title"><h2>{row.employeeName}</h2><p className="roster-section-sub">{row.branchName??'Not recorded'} · {displayBusinessDate(row.businessDate)}</p></div><RecordStatusBadge label={label[row.status]} tone={tone}/></div>
  <div className="attendance-receipt-grid">
   <div className="roster-readonly-field"><span className="roster-field-label">Recorded workplace</span><div className="roster-readonly-box roster-readonly-icon"><WorkspaceIcon name="building"/><strong>{row.branchName??'Not recorded'}</strong></div></div>
   <div className="roster-readonly-field"><span className="roster-field-label">Business date</span><div className="roster-readonly-box roster-readonly-icon"><WorkspaceIcon name="calendar"/><span>{displayBusinessDate(row.businessDate)}</span></div></div>
   <div className="roster-readonly-field"><span className="roster-field-label">Status</span><div className="roster-readonly-box roster-readonly-icon"><WorkspaceIcon name="checkCircle"/><span>{label[row.status]}</span></div></div>
   <div className="roster-readonly-field"><span className="roster-field-label">Schedule</span><div className="roster-readonly-box roster-readonly-icon"><WorkspaceIcon name="calendar"/><span>{row.scheduled===null?'Schedule not configured':row.scheduled?'Scheduled':'Not scheduled'}</span></div></div>
   <div className="roster-readonly-field"><span className="roster-field-label">Clock-in</span><div className="roster-readonly-box roster-readonly-icon"><WorkspaceIcon name="clock"/><span>{row.markedAt?displayAttendanceTime(row.markedAt):'Not recorded'}</span></div></div>
   <div className="roster-readonly-field"><span className="roster-field-label">Clock-out</span><div className="roster-readonly-box roster-readonly-icon"><WorkspaceIcon name="history"/><span>{row.clockedOutAt?displayAttendanceTime(row.clockedOutAt):'Not recorded'}</span></div></div>
   <div className="roster-readonly-field"><span className="roster-field-label">Working start</span><div className="roster-readonly-box roster-readonly-icon"><WorkspaceIcon name="clock"/><span>{row.workStart??'Not configured'}</span></div></div>
   {row.geofenceResult&&<div className="roster-readonly-field"><span className="roster-field-label">Clock-in location</span><div className="roster-readonly-box roster-readonly-icon"><WorkspaceIcon name="location"/><span>{row.geofenceResult==='WITHIN_RADIUS'?'Within workplace':'Not required'}</span></div></div>}
   {row.clockOutGeofenceResult&&<div className="roster-readonly-field"><span className="roster-field-label">Clock-out location</span><div className="roster-readonly-box roster-readonly-icon"><WorkspaceIcon name="location"/><span>{row.clockOutGeofenceResult==='WITHIN_RADIUS'?'Within workplace':'Not required'}</span></div></div>}
  </div>
  {row.status==='UNKNOWN'&&<div className="roster-info-callout" role="note"><WorkspaceIcon name="info"/><span>No absence inferred. Attendance status is unknown for this date.</span></div>}
  <div className="attendance-receipt-actions">{permit&&<button className="primary-button attendance-toolbar-btn" onClick={()=>setPhoto('in')}><WorkspaceIcon name="camera"/><span>View clock-in selfie</span></button>}{permitOut&&<button className="secondary-button attendance-toolbar-btn" onClick={()=>setPhoto('out')}><WorkspaceIcon name="camera"/><span>View clock-out selfie</span></button>}<button className="secondary-button attendance-toolbar-btn" onClick={onBack}><WorkspaceIcon name="close"/><span>Return to records</span></button></div>
 </section></main>;
}
function Results(props:Props&{filter:Filter;onFilters:()=>void;filterEditor?:React.ReactNode}){
 const {filter,own,me,onUnauthorized}=props;
 const [stack,setStack]=useState<(string|null)[]>([null]),[rev,setRev]=useState(0),[selected,setSelected]=useState<AttendanceHistoryRow|null>(null),[limit,setLimit]=useViewPreference<DirectoryLimit>('attendance:'+String(own)+':limit',()=>25);
 const [state,setState]=useState<{data:AttendanceOwnHistoryPage|AttendanceRecordsPage|null;error:Notice|null;busy:boolean}>({data:null,error:null,busy:true});
 const cursor=stack.at(-1)??null;
 const pending=()=>{setSelected(null);setState({data:null,error:null,busy:true});};
 useEffect(()=>{let live=true;setSelected(null);setState({data:null,error:null,busy:true});const q={from:filter.from,to:filter.to,cursor,limit};
 const task=own?attendanceHistoryApi.own(q):attendanceHistoryApi.records({...q,...(props.employeeId?{employeeId:props.employeeId}:{}),...(filter.branches.length?{branchIds:filter.branches.map(x=>x.id).join(',')}:{}),...(filter.status?{status:filter.status}:{})});
 void task.then(data=>{if(live)setState({data,error:null,busy:false});}).catch(e=>{if(live){const error=notice(e);setState({data:null,error,busy:false});if(error.status===401)onUnauthorized();}});return()=>{live=false;};},[cursor,rev,filter,own,me.policyVersion,props.employeeId,limit]);
 useActiveReadRefresh(!selected&&!state.busy,()=>setRev(n=>n+1));
 if(selected&&!own&&allowed(me,RECORDS))return <Detail row={selected} me={me} onBack={()=>{pending();setRev(x=>x+1);}} onUnauthorized={onUnauthorized}/>;
 const data=state.data,counts=data&&'counts'in data?data.counts:null;
 return <main className="workspace-content enterprise-admin attendance-content"><Title title={own?'My attendance history':'Attendance records'} subtitle={(props.employeeName?props.employeeName+' · ':own?'Your attendance records for the selected period · ':'')+displayBusinessDate(filter.from)+' – '+displayBusinessDate(filter.to)}/>
 {own&&<Tabs {...props}/>} {!own&&<SummaryCards label="Attendance overview" busy={state.busy} cards={[
 {key:'present',label:'Present',value:counts?.present,icon:'shield',tone:'success',description:'Confirmed marks'},
 {key:'absent',label:'Absent',value:counts?.absent,icon:'close',tone:'danger',description:'Elapsed scheduled days only'},
 {key:'notMarked',label:'Not yet marked',value:counts?.notMarked,icon:'clock',tone:'warning',description:'Scheduled today'},
 {key:'unknown',label:'Unknown',value:counts?.unknown,icon:'calendar',tone:'neutral',description:'No mark, nonworking day or unverified schedule'}
 ]} caption={state.busy?'Loading totals…':!counts?'Totals unavailable. Refresh to try again.':'Totals reflect selected workplaces and date range, before the status filter. Automatic and manual schedules use verified workplace evidence. Nonworking days and unverified schedules are not counted absent.'}/>}<div className="enterprise-filter-panel directory-search-toolbar"><div className="directory-search-actions"><DirectoryControls limit={limit} busy={state.busy} onLimit={v=>{pending();setLimit(v);setStack([null]);}}/><button className="secondary-button attendance-toolbar-btn" aria-expanded={!!props.filterEditor} onClick={props.onFilters}><WorkspaceIcon name="settings"/><span>Filters</span></button><button className="secondary-button attendance-toolbar-btn" disabled={state.busy} onClick={()=>{pending();setStack([null]);setRev(n=>n+1);}}><WorkspaceIcon name="refresh"/><span>Refresh</span></button></div></div>
 {props.filterEditor}
 {!own&&<p className="workspace-note">{filter.branches.length?filter.branches.map(x=>x.name).join(', '):'All authorized workplaces'} · {filter.status?label[filter.status]:'All statuses'}</p>}
 {state.busy?<Busy/>:state.error?<Alert value={state.error}/>:data?<>
 {data.items.length?<DirectoryTable label="Attendance records" rows={data.items.map((row,i)=>({...row,id:row.markId??row.businessDate+'|'+i}))} columns={[
 {key:'name',label:own?'Business date':'Employee',primary:true,render:row=>own?displayBusinessDate(row.businessDate):<DirectoryRecordName name={row.employeeName} avatar onOpen={()=>setSelected(row)}/>},
 ...(!own?[{key:'date',label:'Date',render:(row:AttendanceHistoryRow)=>displayBusinessDate(row.businessDate)}]:[]),
 {key:'branch',label:'Workplace',render:row=>row.branchName??'Not recorded'},
 {key:'in',label:'Clock-in',render:row=>row.markedAt?displayAttendanceTime(row.markedAt):'—'},
 {key:'out',label:'Clock-out',render:row=>row.clockedOutAt?displayAttendanceTime(row.clockedOutAt):'—'},
 {key:'schedule',label:'Schedule',render:row=>scheduleText(row)},
 {key:'status',label:'Status',render:row=><RecordStatusBadge label={label[row.status]} tone={row.status==='PRESENT'?'success':row.status==='ABSENT'?'danger':row.status==='NOT_MARKED'?'warning':'neutral'}/>},
 ...(!own?[{key:'actions',label:'Actions',render:(row:AttendanceHistoryRow)=><DirectoryRowAction label="View" onClick={()=>setSelected(row)}/>}]:[])
 ]}><Pager count={data.items.length} pageNumber={stack.length} busy={state.busy} previous={stack.length>1} next={!!data.nextCursor} onPrevious={()=>{pending();setStack(v=>v.slice(0,-1));}} onNext={()=>{if(data.nextCursor){pending();setStack(v=>[...v,data.nextCursor]);}}}/></DirectoryTable>:<section className="workspace-card admin-empty"><h2>No attendance records</h2><p>No records match these filters. No absence is inferred when a schedule is not configured.</p>{stack.length>1&&<button className="secondary-button" onClick={()=>{pending();setStack(v=>v.slice(0,-1));}}>Previous page</button>}</section>}
</>:null}</main>;
}
export function AttendanceHistory(props:Props){
 return <AttendanceHistoryScreen key={props.me.user.id+'|'+props.me.policyVersion+'|'+props.own+'|'+(props.employeeId??'')} {...props}/>;
}
function AttendanceHistoryScreen(props:Props){
 const permitted=props.own?allowed(props.me,HISTORY)&&allowed(props.me,'employees.portal.access'):allowed(props.me,RECORDS);
 const [filter,setFilter]=useViewPreference<Filter|null>('attendance:'+String(props.own)+':filter:'+ (props.employeeId??''),()=>{const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());const get=(k:string)=>parts.find(p=>p.type===k)?.value;const today=get('year')+'-'+get('month')+'-'+get('day');return {from:today,to:today,branches:!props.own&&!props.employeeId&&props.workingLocation?.active?[{id:props.workingLocation.id,name:props.workingLocation.name+(props.workingLocation.type==='WAREHOUSE'?' (Warehouse)':' (Branch)'),active:true}]:[],status:''};}),[editing,setEditing]=useState(()=>!filter);
 if(!permitted)return <main className="workspace-content enterprise-admin attendance-content"><Title title="Attendance access unavailable"/><p role="alert">Contact your administrator to review your attendance permissions.</p></main>;
 if(!filter)return <main className="workspace-content enterprise-admin attendance-content"><Title title={props.own?'My attendance history':'Attendance records'}/><FilterForm initial={{from:'',to:'',branches:[],status:''}} own={props.own} onApply={f=>{setFilter(f);setEditing(false);}} onUnauthorized={props.onUnauthorized}/></main>;
 return <Results key={JSON.stringify(filter)} {...props} filter={filter} onFilters={()=>setEditing(v=>!v)} filterEditor={editing?<FilterForm initial={filter} own={props.own} onApply={f=>{setFilter(f);setEditing(false);}} onCancel={()=>setEditing(false)} onUnauthorized={props.onUnauthorized}/>:undefined}/>;
}
