import {useDebouncedSearch} from '../../shared/use-debounced-search.ts';
import {useViewPreference} from '../../shared/view-preferences.tsx';
import {useActiveReadRefresh} from '../../shared/use-active-read-refresh.ts';
import {useEffect,useState} from 'react';
import type {AuthMe,LocationOption,AttendanceHistoryRow,AttendanceOwnHistoryPage,AttendanceRecordsPage,AttendanceReportBranch} from '@beaha/contracts';
import {Alert,Busy,Title,Field,ReadField,Pager,Footer,notice} from '../identity/AdminShared.tsx';
import type {Notice} from '../identity/AdminShared.tsx';
import {displayBusinessDate,displayAttendanceTime} from './attendance-mark-api.ts';
import {attendanceHistoryApi,HISTORY,RECORDS,PHOTO} from './attendance-history-api.ts';
import type {Status} from './attendance-history-api.ts';
import {LoadingState} from '../../shared/Loading.tsx';
import './attendance.css';
type Props={workingLocation?:LocationOption;me:AuthMe;onNavigate:(path:string)=>void;onUnauthorized:()=>void;own:boolean};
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
 const [search,setSearch]=useState(''),[query,setQuery]=useState(''),[cursor,setCursor]=useState<string|null>(null),[rev,setRev]=useState(0),[rows,setRows]=useState<AttendanceReportBranch[]>([]),[next,setNext]=useState<string|null>(null),[error,setError]=useState<Notice|null>(null),[busy,setBusy]=useState(true);
 useEffect(()=>{let live=true;setBusy(true);setError(null);setRows([]);setNext(null);void attendanceHistoryApi.branches({search:query,cursor,limit:25}).then(p=>{if(live){setRows(p.items);setNext(p.nextCursor);}}).catch(e=>{if(live){const n=notice(e);setError(n);if(n.status===401)onUnauthorized();}}).finally(()=>{if(live)setBusy(false);});return()=>{live=false;};},[query,cursor,rev]);
 useDebouncedSearch(search,query,value=>{setQuery(value);setCursor(null);});
 return <section className="workspace-card"><h2>Workplaces</h2><p className="workspace-note">{selected.length?selected.length+' selected':'All authorized workplaces'}. Historical inactive workplaces remain available when permitted.</p>
 {selected.map(row=><div className="attendance-selected" key={row.id}><span>{row.name}</span><button className="text-button" onClick={()=>onSelected(selected.filter(x=>x.id!==row.id))}>Remove</button></div>)}
 <div className="admin-search"><input className="admin-input" aria-label="Search authorized workplaces" placeholder="Search workplaces" value={search} maxLength={120} onChange={e=>setSearch(e.target.value)}/></div>
 {busy?<LoadingState message="Loading workplaces…"/>:error?<><Alert value={error}/><button className="secondary-button" onClick={()=>setRev(v=>v+1)}>Refresh workplaces</button></>:rows.length?rows.map(row=><label className="admin-check" key={row.id}><input type="checkbox" checked={selected.some(x=>x.id===row.id)} disabled={selected.length>=25&&!selected.some(x=>x.id===row.id)} onChange={e=>onSelected(e.target.checked?[...selected,row]:selected.filter(x=>x.id!==row.id))}/>{row.name}{row.active?'':' · Inactive'}</label>):<p>No permitted workplaces match the search.</p>}
 <div className="admin-actions">{cursor&&<button className="text-button" disabled={busy} onClick={()=>setCursor(null)}>First page</button>}{next&&<button className="text-button" disabled={busy} onClick={()=>setCursor(next)}>Next workplaces</button>}</div></section>;
}
function FilterForm({initial,own,onApply,onCancel,onUnauthorized}:{initial:Filter;own:boolean;onApply:(f:Filter)=>void;onCancel?:()=>void;onUnauthorized:()=>void}){
 const [draft,setDraft]=useState(initial),[error,setError]=useState<Notice|null>(null);
 function submit(e:React.FormEvent){e.preventDefault();if(!draft.from||!draft.to||draft.from>draft.to||(Date.parse(draft.to)-Date.parse(draft.from))/86400000>=31){setError({field:'to',message:'Choose a valid range of up to 31 calendar days.'});return;}setError(null);onApply(draft);}
 return <><main className="workspace-content attendance-content"><Title title={own?'My attendance history':'Attendance filters'} subtitle={own?'Your own records only':'Authorized record scope only'} back={onCancel}/>
 <form id="attendance-history-filter" className="workspace-card attendance-form" onSubmit={submit} noValidate>
 <Field id="from" label="From" error={error}><input className="admin-input" id="from" type="date" value={draft.from} onChange={e=>setDraft({...draft,from:e.target.value})} required/></Field>
 <Field id="to" label="To" error={error}><input className="admin-input" id="to" type="date" value={draft.to} onChange={e=>setDraft({...draft,to:e.target.value})} required/></Field>
 {!own&&<Field id="status" label="Status"><select className="admin-select" id="status" value={draft.status} onChange={e=>setDraft({...draft,status:e.target.value as Filter['status']})}><option value="">All</option>{(Object.keys(label) as Status[]).map(s=><option key={s} value={s}>{label[s]}</option>)}</select></Field>}</form>
 {!own&&<BranchPicker selected={draft.branches} onSelected={branches=>setDraft(x=>({...x,branches}))} onUnauthorized={onUnauthorized}/>}
 <p className="workspace-note">Select today or earlier. Missing schedules are not treated as absence.</p></main><Footer><button className="primary-button" type="submit" form="attendance-history-filter">Apply filters</button>{onCancel&&<button className="secondary-button" onClick={onCancel}>Cancel</button>}</Footer></>;
}
function PrivateSelfie({row,clockOut,onClose,onUnauthorized}:{row:AttendanceHistoryRow;clockOut:boolean;onClose:()=>void;onUnauthorized:()=>void}){
 const available=clockOut?row.clockOutPhotoAvailable===true:row.photoAvailable;
 const [url,setUrl]=useState(''),[error,setError]=useState<Notice|null>(null),[busy,setBusy]=useState(true),[rev,setRev]=useState(0);
 useEffect(()=>{let live=true,objectUrl='';const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),15000);setUrl('');setError(null);setBusy(true);
 if(!row.markId||!available){setBusy(false);setError({message:'The requested image is unavailable.'});return()=>clearTimeout(timer);}
 void attendanceHistoryApi.selfie(row.markId,controller.signal,clockOut).then(blob=>{if(live){objectUrl=URL.createObjectURL(blob);setUrl(objectUrl);}}).catch(e=>{if(live){const n=notice(e);setError(n);if(n.status===401)onUnauthorized();}}).finally(()=>{clearTimeout(timer);if(live)setBusy(false);});
 return()=>{live=false;clearTimeout(timer);controller.abort();if(objectUrl)URL.revokeObjectURL(objectUrl);};},[row.markId,available,clockOut,rev]);
 useEffect(()=>{function hidden(){if(document.visibilityState==='hidden')onClose();}document.addEventListener('visibilitychange',hidden);return()=>document.removeEventListener('visibilitychange',hidden);},[onClose]);
 return <><main className="workspace-content attendance-content"><Title title={error?'Selfie unavailable':clockOut?'Private clock-out selfie':'Private clock-in selfie'} subtitle={error?'No private image was disclosed.':'Authorized HR viewer only'} back={onClose}/>
 {busy?<Busy/>:error?<><Alert value={error}/><button className="secondary-button" onClick={()=>setRev(v=>v+1)}>Retry image</button></>:url?<section className="workspace-card attendance-selfie"><img src={url} alt="Protected attendance selfie" onError={()=>{URL.revokeObjectURL(url);setUrl('');setError({message:'The requested image is unavailable.'});}}/><p>{row.employeeName} · {displayBusinessDate(row.businessDate)} · {row.branchName}</p><p className="workspace-note">Access to the recorded workplace and separate image permission required.</p></section>:null}</main><Footer><button className="primary-button" onClick={onClose}>Close</button></Footer></>;
}
function Detail({row,me,onBack,onUnauthorized}:{row:AttendanceHistoryRow;me:AuthMe;onBack:()=>void;onUnauthorized:()=>void}){
 const [photo,setPhoto]=useState<'in'|'out'|null>(null);const permitted=allowed(me,RECORDS)&&allowed(me,PHOTO)&&!!row.markId,permit=permitted&&row.photoAvailable,permitOut=permitted&&row.clockOutPhotoAvailable===true;
 if(photo&&(photo==='in'?permit:permitOut))return <PrivateSelfie key={photo} row={row} clockOut={photo==='out'} onClose={()=>setPhoto(null)} onUnauthorized={onUnauthorized}/>;
 return <><main className="workspace-content attendance-content"><Title title={row.status==='UNKNOWN'&&row.scheduled===null?'Schedule not configured':'Attendance detail'} subtitle={row.employeeName+' · '+label[row.status]} back={onBack}/>
 <section className="workspace-card attendance-form"><ReadField label="Recorded workplace" value={row.branchName??'Not recorded'}/><ReadField label="Business date" value={displayBusinessDate(row.businessDate)}/><ReadField label="Status" value={label[row.status]}/><ReadField label="Schedule" value={row.scheduled===null?'Schedule not configured':row.scheduled?'Scheduled':'Not scheduled'}/><ReadField label="Clock-in" value={row.markedAt?displayAttendanceTime(row.markedAt):'Not recorded'}/><ReadField label="Clock-out" value={row.clockedOutAt?displayAttendanceTime(row.clockedOutAt):'Not recorded'}/><ReadField label="Working start" value={row.workStart??'Not configured'}/>{row.geofenceResult&&<ReadField label="Clock-in location" value={row.geofenceResult==='WITHIN_RADIUS'?'Within workplace':'Not required'}/>} {row.clockOutGeofenceResult&&<ReadField label="Clock-out location" value={row.clockOutGeofenceResult==='WITHIN_RADIUS'?'Within workplace':'Not required'}/>}</section>
 {row.status==='UNKNOWN'&&<p className="workspace-note">No absence inferred. Attendance status is unknown for this date.</p>}</main><Footer>{permit&&<button className="primary-button" onClick={()=>setPhoto('in')}>View clock-in selfie</button>}{permitOut&&<button className="secondary-button" onClick={()=>setPhoto('out')}>View clock-out selfie</button>}<button className="secondary-button" onClick={onBack}>Return to records</button></Footer></>;
}
function Results(props:Props&{filter:Filter;onFilters:()=>void}){
 const {filter,own,me,onUnauthorized}=props;
 const [stack,setStack]=useState<(string|null)[]>([null]),[rev,setRev]=useState(0),[selected,setSelected]=useState<AttendanceHistoryRow|null>(null),[list,setList]=useState(false);
 const [state,setState]=useState<{data:AttendanceOwnHistoryPage|AttendanceRecordsPage|null;error:Notice|null;busy:boolean}>({data:null,error:null,busy:true});
 const cursor=stack.at(-1)??null;
 const pending=()=>{setSelected(null);setState({data:null,error:null,busy:true});};
 useEffect(()=>{let live=true;setSelected(null);setState({data:null,error:null,busy:true});const q={from:filter.from,to:filter.to,cursor,limit:25};
 const task=own?attendanceHistoryApi.own(q):attendanceHistoryApi.records({...q,...(filter.branches.length?{branchIds:filter.branches.map(x=>x.id).join(',')}:{}),...(filter.status?{status:filter.status}:{})});
 void task.then(data=>{if(live)setState({data,error:null,busy:false});}).catch(e=>{if(live){const error=notice(e);setState({data:null,error,busy:false});if(error.status===401)onUnauthorized();}});return()=>{live=false;};},[cursor,rev,filter,own,me.policyVersion]);
 useActiveReadRefresh(!selected&&!state.busy,()=>setRev(n=>n+1));
 if(selected&&!own&&allowed(me,RECORDS))return <Detail row={selected} me={me} onBack={()=>{pending();setRev(x=>x+1);}} onUnauthorized={onUnauthorized}/>;
 const data=state.data,counts=data&&'counts'in data?data.counts:null;
 return <main className="workspace-content attendance-content"><Title title={own?'My attendance history':list?'Attendance records':'Attendance overview'} subtitle={displayBusinessDate(filter.from)+' – '+displayBusinessDate(filter.to)}/>
 <Tabs {...props}/><div className="admin-actions"><button className="secondary-button" onClick={props.onFilters}>Filters</button><button className="secondary-button" disabled={state.busy} onClick={()=>{pending();setStack([null]);setRev(n=>n+1);}}>Refresh</button></div>
 {!own&&<p className="workspace-note">{filter.branches.length?filter.branches.map(x=>x.name).join(', '):'All authorized workplaces'} · {filter.status?label[filter.status]:'All statuses'}</p>}
 {state.busy?<Busy/>:state.error?<Alert value={state.error}/>:data?<>{counts&&!list&&<><section className="attendance-metrics" aria-label="Attendance overview">{([{key:'present',title:'Present',description:'Confirmed marks'},{key:'absent',title:'Absent',description:'Elapsed scheduled days only'},{key:'notMarked',title:'Not yet marked',description:'Scheduled today'},{key:'unknown',title:'Unknown',description:'No confirmed mark or eligible schedule'}] as const).map(item=><article className="workspace-card" key={item.key}><h2>{item.title}</h2><strong>{counts[item.key]}</strong><p>{item.description}</p></article>)}</section><p className="workspace-note">Totals reflect selected workplaces and date range, before the status filter. Historical days without a recorded assignment are not inferred.</p><button className="primary-button" onClick={()=>setList(true)}>View records</button></>}
 {(own||list)&&<>{data.items.length?<section className="workspace-card admin-list" aria-label="Attendance records">{data.items.map((row,i)=><article className="admin-row" key={row.markId??row.businessDate+'|'+i}><div><strong>{own?displayBusinessDate(row.businessDate):row.employeeName} · {label[row.status]}</strong><p>{!own?displayBusinessDate(row.businessDate)+' · ':''}{scheduleText(row)}{row.branchName?' · '+row.branchName:''}</p></div>{!own&&<button className="text-button" onClick={()=>setSelected(row)}>Open</button>}</article>)}</section>:<section className="workspace-card admin-empty"><h2>No attendance records</h2><p>No records match these filters. No absence is inferred when a schedule is not configured.</p></section>}<Pager count={data.items.length} busy={state.busy} previous={stack.length>1} next={!!data.nextCursor} onPrevious={()=>{pending();setStack(v=>v.slice(0,-1));}} onNext={()=>{if(data.nextCursor){pending();setStack(v=>[...v,data.nextCursor]);}}}/>{!own&&<button className="secondary-button" onClick={()=>setList(false)}>View overview</button>}</>}</>:null}</main>;
}
export function AttendanceHistory(props:Props){
 return <AttendanceHistoryScreen key={props.me.user.id+'|'+props.me.policyVersion+'|'+props.own} {...props}/>;
}
function AttendanceHistoryScreen(props:Props){
 const permitted=props.own?allowed(props.me,HISTORY)&&allowed(props.me,'employees.portal.access'):allowed(props.me,RECORDS);
 const [filter,setFilter]=useViewPreference<Filter|null>('attendance:'+String(props.own)+':filter',()=>null),[editing,setEditing]=useState(()=>!filter);
 if(!permitted)return <main className="workspace-content attendance-content"><Title title="Attendance access unavailable"/><p role="alert">Contact your administrator to review your attendance permissions.</p></main>;
 if(editing||!filter)return <><div className="attendance-filter-nav"><Tabs {...props}/></div><FilterForm initial={filter??{from:'',to:'',branches:!props.own&&props.workingLocation?.active?[{id:props.workingLocation.id,name:props.workingLocation.name+(props.workingLocation.type==='WAREHOUSE'?' (Warehouse)':''),active:true}]:[],status:''}} own={props.own} onApply={f=>{setFilter(f);setEditing(false);}} onCancel={filter?()=>setEditing(false):undefined} onUnauthorized={props.onUnauthorized}/></>;
 return <Results {...props} filter={filter} onFilters={()=>setEditing(true)}/>;
}
