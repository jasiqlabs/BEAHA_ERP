import {FormPage,FormPanel} from '../../shared/FormLayout.tsx';
import {DirectoryControls} from '../../shared/DirectoryControls.tsx';
import type {DirectoryLimit} from '../../shared/DirectoryControls.tsx';
import {DirectoryTable,RecordStatusBadge,DirectoryRecordName,DirectoryRowAction} from '../../shared/DirectoryTable.tsx';
import {DirectorySearchToolbar} from '../../shared/DirectorySearchToolbar.tsx';
import {SearchableSelect} from '../../shared/SearchableSelect.tsx';
import {SelectDropdown} from '../../shared/SelectDropdown.tsx';
import {useDebouncedSearch} from '../../shared/use-debounced-search.ts';
import {useViewPreference} from '../../shared/view-preferences.tsx';
import {useEffect,useState,useRef} from 'react';
import type {AuthMe,LocationOption,AttendanceBranchPage,AttendanceSettings,AttendanceSettingsInput,AttendanceRosterPage,AttendanceRosterItem,AttendanceRosterInput} from '@beaha/contracts';
import {Alert,Busy,Title,Footer,Pager,Field,ReadField,UnknownActions,notice,useLogicalMutation,useUnsavedDraft,confirmDraftDiscard} from '../identity/AdminShared.tsx';
import type {Notice} from '../identity/AdminShared.tsx';
import {ATT,attendanceApi} from './attendance-api.ts';
import {displayBusinessDate} from './attendance-mark-api.ts';
import {LoadingLabel} from '../../shared/Loading.tsx';
import {WorkspaceIcon} from '../../shared/WorkspaceIcon.tsx';
import './attendance.css';
type Props={workingLocation?:LocationOption;me:AuthMe;path:string;onNavigate:(path:string)=>void;onUnauthorized:()=>void};
type Purpose='settings'|'roster';
const root='/attendance';
const accessLost=(n:Notice|null)=>!!n&&[401,403,404].includes(n.status??0);
const can=(me:AuthMe,action:string)=>me.deliveredActions.includes(action);
function useLoad<T>(load:()=>Promise<T>,key:string,onUnauthorized:()=>void){
 const [state,setState]=useState<{key:string;data:T|null;error:Notice|null;busy:boolean}>({key:'',data:null,error:null,busy:true}),[rev,setRev]=useState(0);
 const token=key+'|'+rev;
 useEffect(()=>{let current=true;setState({key:token,data:null,error:null,busy:true});void load().then(data=>{if(current)setState({key:token,data,error:null,busy:false});}).catch(e=>{if(current){const error=notice(e);setState({key:token,data:null,error,busy:false});if(error.status===401)onUnauthorized();}});return()=>{current=false;};},[token]);
 return {...(state.key===token?state:{data:null,error:null,busy:true}),reload:()=>setRev(n=>n+1)};
}
function Empty({title,copy}:{title:string;copy:string}){return <section className="workspace-card admin-empty"><h2>{title}</h2><p>{copy}</p></section>;}
function Retry({error,reload}:{error:Notice|null;reload:()=>void}){return <><Alert value={error}/><button className="secondary-button" onClick={reload}>Refresh</button></>;}
function RosterSteps({current}:{current:1|2|3}){
 return <ol className="roster-steps" aria-label="Roster setup progress">{['Workplace','Business date','Roster records'].map((label,index)=><li key={label} className={index+1<current?'roster-step-done':undefined} aria-current={index+1===current?'step':undefined}><span className="roster-step-number" aria-hidden="true">{index+1}</span><span>{label}</span></li>)}</ol>;
}
function Branches({purpose,onNavigate,onUnauthorized,workingLocation}:Props&{purpose:Purpose}){
 const [branch,setBranch]=useState<AttendanceBranchPage['items'][number]|null>(null),touched=useRef(false);
 const title=purpose==='settings'?'Workplace settings':'Roster & schedules';
 // Header selection is a suggestion until this feature's server lookup confirms eligibility.
 useEffect(()=>{if(!workingLocation?.active)return;let live=true;void attendanceApi.branches(purpose,{search:workingLocation.name,cursor:null,limit:25}).then(p=>{if(live&&!touched.current){const found=p.items.find(row=>row.id===workingLocation.id);if(found)setBranch(old=>old??found);}}).catch(e=>{if(live&&notice(e).status===401)onUnauthorized();});return()=>{live=false;};},[purpose,workingLocation?.id]);
 return <FormPage size="compact" className="attendance-content"><Title title={title} subtitle={purpose==='roster'?'Choose a workplace to view employee schedules.':'Select an authorized workplace'}/><FormPanel>
 {purpose==='roster'&&<RosterSteps current={1}/>}
 <section className={purpose==='roster'?'enterprise-filter-panel roster-selection-panel centered-form-body':'workspace-card attendance-scope-card centered-form-body'}><SearchableSelect<AttendanceBranchPage['items'][number]> label="Workplace" value={branch?.id??''} selectedLabel={branch?.name} placeholder="Choose workplace" load={(search,cursor)=>attendanceApi.branches(purpose,{search,cursor,limit:25})} onChange={(_,row)=>{touched.current=true;setBranch(row??null);}} errorMessage={e=>notice(e).message} onError={e=>{touched.current=true;setBranch(null);if(notice(e).status===401)onUnauthorized();}}/><button type="button" className="primary-button" disabled={!branch} onClick={()=>branch&&onNavigate(root+'/'+purpose+'/'+branch.id)}>Open {purpose==='settings'?'settings':'roster'}</button>{purpose==='roster'&&<p className="roster-selection-note">Select the workplace, then choose a date to view its employee schedules.</p>}</section></FormPanel></FormPage>;
}
const textNumber=(v:number|null)=>v===null?'':String(v);
function validNumber(text:string,min:number,max:number,scale:number):number|null{
 if(!/^-?(?:[0-9]+(?:\.[0-9]+)?|\.[0-9]+)$/.test(text.trim()))return null;
 const n=Number(text);return Number.isFinite(n)&&n>=min&&n<=max&&Number(n.toFixed(scale))===n?n:null;
}
function SettingsEditor({me,record,onSaved,onBack,onRefresh,onUnauthorized}:Pick<Props,'me'|'onUnauthorized'>&{record:AttendanceSettings;onSaved:()=>void;onBack:()=>void;onRefresh:()=>void}){
 const [enabled,setEnabled]=useState(record.geofenceEnabled),[start,setStart]=useState(record.workStart??''),[lat,setLat]=useState(textNumber(record.latitude)),[lon,setLon]=useState(textNumber(record.longitude)),[radius,setRadius]=useState(textNumber(record.radiusM)),[local,setLocal]=useState<Notice|null>(null);
 const editable=can(me,ATT.settingsManage)&&record.allowedActions.includes(ATT.settingsManage);
 const attendanceDraft=JSON.stringify([enabled,start,lat,lon,radius]),attendanceDraftInitial=useRef(attendanceDraft);
 const dirtyDraft=attendanceDraft!==attendanceDraftInitial.current,clearSettings=useUnsavedDraft(dirtyDraft);
 const cancel=()=>{if(confirmDraftDiscard(dirtyDraft)){clearSettings();onBack();}};
 const mutation=useLogicalMutation<Omit<AttendanceSettingsInput,'requestKey'>>(ATT.settingsManage,body=>attendanceApi.saveSettings(record.branchId,body,me.csrfToken),()=>{clearSettings();onSaved();},onUnauthorized,me.user.id,record.branchId,(key,action)=>attendanceApi.operation(key,action,record.branchId,record.branchId,null));
 const error=local??mutation.error,stale=mutation.error?.code==='STALE_RECORD';
 function change(field:string){if(local?.field===field)setLocal(null);if(mutation.error?.field===field)mutation.clearError();}
 function submit(e:React.FormEvent){e.preventDefault();if(!editable||mutation.locked||stale)return;
  const latitude=enabled?validNumber(lat,-90,90,6):null,longitude=enabled?validNumber(lon,-180,180,6):null,radiusM=enabled?validNumber(radius,0.01,9999999.99,2):null;
  if(enabled&&latitude===null){setLocal({field:'latitude',message:'Enter valid workplace coordinates (latitude).'});return;}
  if(enabled&&longitude===null){setLocal({field:'longitude',message:'Enter valid workplace coordinates (longitude).'});return;}
  if(enabled&&radiusM===null){setLocal({field:'radiusM',message:'Enter a positive radius in metres.'});return;}
  setLocal(null);mutation.submit({geofenceEnabled:enabled,latitude,longitude,radiusM,workStart:start||null,expectedVersion:record.version});
 }
 if(accessLost(mutation.error))return <main className="workspace-content enterprise-admin attendance-content"><Title title="Access unavailable" back={onBack}/><Alert value={mutation.error}/></main>;
 return <FormPage size="standard" className="attendance-content"><Title title="Workplace settings" subtitle={record.branchName+' · '+(editable?'authorized configuration':'read only')} back={mutation.locked?undefined:cancel}/><FormPanel>
 {!editable?<section className="workspace-card attendance-form centered-form-body"><ReadField label="Working start" value={record.workStart??'Not configured'}/><ReadField label="Geofence" value={record.geofenceEnabled?'Enabled':'Disabled'}/>{record.geofenceEnabled&&<ReadField label="Radius" value={record.radiusM+' metres'}/>}</section>:
 <form id="attendance-settings-form" className="workspace-card admin-form attendance-form centered-form-body" onSubmit={submit} noValidate><fieldset disabled={mutation.locked||stale}><h2 className="payroll-section-heading">Working hours</h2>
 <Field id="workStart" label="Working start" error={error}><input id="workStart" className="admin-input" type="time" step="1" value={start} aria-invalid={error?.field==='workStart'} onChange={e=>{setStart(e.target.value);change('workStart');}}/></Field>
 <h2 className="payroll-section-heading">Location verification</h2><SelectDropdown id="geofenceEnabled" label="Geofence" value={enabled?'yes':'no'} options={[{value:'no',label:'Disabled'},{value:'yes',label:'Enabled'}]} disabled={mutation.locked||stale} invalid={error?.field==='geofenceEnabled'} onChange={v=>{setEnabled(v==='yes');setLocal(null);if(mutation.error?.field)mutation.clearError();}}/>
 {enabled&&<><Field id="latitude" label="Latitude" error={error}><input id="latitude" className="admin-input" inputMode="decimal" value={lat} aria-invalid={error?.field==='latitude'} onChange={e=>{setLat(e.target.value);change('latitude');}}/></Field><Field id="longitude" label="Longitude" error={error}><input id="longitude" className="admin-input" inputMode="decimal" value={lon} aria-invalid={error?.field==='longitude'} onChange={e=>{setLon(e.target.value);change('longitude');}}/></Field><Field id="radiusM" label="Radius (metres)" error={error}><input id="radiusM" className="admin-input" inputMode="decimal" value={radius} placeholder="100 (suggested)" aria-invalid={error?.field==='radiusM'} onChange={e=>{setRadius(e.target.value);change('radiusM');}}/></Field></>}
 </fieldset></form>}
 <p className="workspace-note">{enabled?'Location must be within the radius, including reported accuracy.':'Location permission and coordinates are not required.'}</p>
 {error&&!['workStart','geofenceEnabled','latitude','longitude','radiusM'].includes(error.field??'')&&<Alert value={error}/>}
 {stale&&<button className="secondary-button" onClick={onRefresh}>Refresh and review latest settings</button>}{editable&&<UnknownActions mutation={mutation}/>}
 {editable&&<Footer><button className="secondary-button" disabled={mutation.locked} onClick={cancel}>Cancel</button><button className="primary-button" type="submit" form="attendance-settings-form" disabled={mutation.locked||stale}><LoadingLabel active={mutation.state==='pending'}>{mutation.state==='pending'?'Saving…':'Save settings'}</LoadingLabel></button></Footer>}</FormPanel></FormPage>;
}
function Settings({branchId,me,onNavigate,onUnauthorized}:Props&{branchId:string}){
 const [saved,setSaved]=useState(false),result=useLoad(()=>attendanceApi.settings(branchId),branchId,onUnauthorized),back=()=>onNavigate(root+'/settings');
 if(!result.data)return <main className="workspace-content enterprise-admin attendance-content"><Title title="Workplace settings" back={back}/>{saved&&<p role="status">{result.busy?'Settings saved. Refreshing latest details.':'Settings saved. Latest details could not be loaded.'}</p>}{result.busy?<Busy/>:<Retry error={result.error} reload={result.reload}/>}</main>;
 return <>{saved&&<div className="attendance-confirmed" role="status">Settings saved.</div>}<SettingsEditor key={branchId+'|'+result.data.version} me={me} record={result.data} onSaved={()=>{setSaved(true);result.reload();}} onBack={back} onRefresh={()=>{setSaved(false);result.reload();}} onUnauthorized={onUnauthorized}/></>;
}
function RosterEditor({me,row,page,onBack,onSaved,onRefresh,onUnauthorized}:Pick<Props,'me'|'onUnauthorized'>&{row:AttendanceRosterItem;page:AttendanceRosterPage;onBack:()=>void;onSaved:()=>void;onRefresh:()=>void}){
 const [scheduled,setScheduled]=useState(row.scheduled===null?'':row.scheduled?'yes':'no'),[start,setStart]=useState(row.startTime??''),[local,setLocal]=useState<Notice|null>(null);
 const editable=can(me,ATT.rosterManage)&&page.allowedActions.includes(ATT.rosterManage);
 const rosterDraft=JSON.stringify([scheduled,start]),rosterDraftInitial=useRef(rosterDraft);
 const dirtyDraft=rosterDraft!==rosterDraftInitial.current,clearRoster=useUnsavedDraft(dirtyDraft);
 const cancel=()=>{if(confirmDraftDiscard(dirtyDraft)){clearRoster();onBack();}};
 const mutation=useLogicalMutation<Omit<AttendanceRosterInput,'requestKey'>>(ATT.rosterManage,body=>attendanceApi.saveRoster(page.branchId,body,me.csrfToken),()=>{clearRoster();onSaved();},onUnauthorized,me.user.id,page.branchId+'|'+row.id+'|'+page.businessDate,(key,action)=>attendanceApi.operation(key,action,page.branchId,row.id,page.businessDate));
 const error=local??mutation.error,stale=['STALE_RECORD','ROSTER_BRANCH_CHANGED','ROSTER_ELAPSED'].includes(mutation.error?.code??'');
 function submit(e:React.FormEvent){e.preventDefault();if(!editable||mutation.locked||stale)return;
  if(!scheduled){setLocal({field:'scheduled',message:'Choose whether this employee is scheduled.'});return;}
  if(scheduled==='yes'&&!start&&!page.workStart){setLocal({field:'startTime',message:'Enter a start time or configure the workplace working start.'});return;}
  setLocal(null);mutation.submit({employeeId:row.id,businessDate:page.businessDate,scheduled:scheduled==='yes',startTime:scheduled==='yes'?(start||null):null,expectedVersion:row.version});
 }
 if(accessLost(mutation.error))return <main className="workspace-content enterprise-admin attendance-content"><Title title="Access unavailable" back={onRefresh}/><Alert value={mutation.error}/></main>;
 return <main className="workspace-content enterprise-admin attendance-content roster-editor-page">
 <div className="admin-page-heading"><div className="admin-title-row"><div>{!mutation.locked&&<button type="button" className="text-button admin-back" onClick={cancel}><span aria-hidden="true">← </span>Back</button>}<h1>{editable?'Employee schedule':'Employee schedule details'}</h1><p className="workspace-subtitle roster-meta-subtitle"><span className="roster-meta-item"><WorkspaceIcon name="building"/><span>{page.branchName}</span></span><span className="roster-meta-sep" aria-hidden="true">|</span><span className="roster-meta-item"><WorkspaceIcon name="calendar"/><span>{displayBusinessDate(page.businessDate)}</span></span>{!editable&&<span className="roster-meta-item">· Read only</span>}</p></div></div></div>
 <div className="roster-editor-grid">
  <section className="workspace-card roster-section-card" aria-label="Employee information">
   <div className="roster-section-head"><span className="roster-section-badge"><WorkspaceIcon name="users"/></span><div><h2>Employee information</h2><p className="roster-section-sub">Set up employee work schedule</p></div></div>
   <div className="roster-section-body">
    <div className="roster-readonly-field"><span className="roster-field-label">Employee</span><div className="roster-readonly-box"><strong>{row.name}</strong></div></div>
    <div className="roster-readonly-field"><span className="roster-field-label">Business date</span><div className="roster-readonly-box roster-readonly-icon"><WorkspaceIcon name="calendar"/><span>{displayBusinessDate(page.businessDate)}</span></div></div>
   </div>
  </section>
  <section className="workspace-card roster-section-card" aria-label="Daily schedule">
   <div className="roster-section-head"><span className="roster-section-badge"><WorkspaceIcon name="calendar"/></span><div><h2>Daily schedule</h2><p className="roster-section-sub">Configure working hours and schedule</p></div></div>
   {!editable?<div className="roster-section-body"><ReadField label="Schedule source" value={row.automatic?'Automatic calendar':row.version==='0'?'Not configured':'Manual override'}/><ReadField label="Schedule" value={<RecordStatusBadge label={row.scheduled===null?'Not configured':row.scheduled?'Scheduled':'Not scheduled'} tone={row.scheduled?'success':'neutral'}/>}/><ReadField label="Start time" value={row.startTime??'Not configured'}/></div>:
   <form id="attendance-roster-form" className="roster-section-body" onSubmit={submit} noValidate><fieldset className="roster-fieldset" disabled={mutation.locked||stale}>
    {row.automatic&&<div className="roster-info-callout" role="note"><WorkspaceIcon name="info"/><span>This schedule is calculated from the configured monthly calendar. Save only if you need an explicit override for this date.</span></div>}
    <SelectDropdown id="scheduled" label="Scheduled to work" value={scheduled} placeholder="Choose schedule" leadingIcon={<WorkspaceIcon name="calendar"/>} options={[{value:'',label:'Choose schedule'},{value:'yes',label:'Scheduled'},{value:'no',label:'Not scheduled'}]} disabled={mutation.locked||stale} invalid={error?.field==='scheduled'} onChange={v=>{setScheduled(v);setLocal(null);if(mutation.error?.field)mutation.clearError();}}/>{error?.field==='scheduled'&&<p className="workspace-note" role="alert">{error.message}</p>}
    {scheduled==='yes'&&<><Field id="startTime" label="Start time" error={error}><div className="roster-time-wrap"><WorkspaceIcon name="clock"/><input id="startTime" className="admin-input" type="time" step="1" value={start} aria-invalid={error?.field==='startTime'} onChange={e=>{setStart(e.target.value);setLocal(null);if(mutation.error?.field==='startTime')mutation.clearError();}}/></div></Field>{page.workStart&&<div className="roster-info-callout" role="note"><WorkspaceIcon name="info"/><span>Leave blank to use the configured workplace start: {page.workStart}.</span></div>}</>}
   </fieldset></form>}
  </section>
 </div>
 <p className="workspace-note roster-editor-note">Only current authorized workplace; elapsed dates cannot be edited. Automatic schedules use the configured calendar and verified employee details. Missing evidence is not absence.</p>
 {error&&!['scheduled','startTime'].includes(error.field??'')&&<Alert value={error}/>}
 {stale&&<button type="button" className="secondary-button" onClick={onRefresh}>Refresh and review latest roster</button>}{editable&&<UnknownActions mutation={mutation}/>}
 {editable&&<footer className="workspace-card roster-editor-footer"><button type="button" className="secondary-button" disabled={mutation.locked} onClick={cancel}><WorkspaceIcon name="close"/><span>Cancel</span></button><button className="primary-button" form="attendance-roster-form" type="submit" disabled={mutation.locked||stale}><WorkspaceIcon name="checkCircle"/><LoadingLabel active={mutation.state==='pending'}>{mutation.state==='pending'?'Saving…':row.automatic?'Save override':'Save schedule'}</LoadingLabel></button></footer>}
 </main>;
}
function RosterRecords({branchId,date,me,onUnauthorized,onChangeDate,onBack}:Pick<Props,'me'|'onUnauthorized'>&{branchId:string;date:string;onChangeDate:()=>void;onBack:()=>void}){
 const [search,setSearch]=useViewPreference('roster:'+branchId+':'+date+':search',()=>''),[query,setQuery]=useViewPreference('roster:'+branchId+':'+date+':query',()=>''),[stack,setStack]=useState<(string|null)[]>([null]),[selected,setSelected]=useState<AttendanceRosterItem|null>(null),[saved,setSaved]=useState(false),[limit,setLimit]=useViewPreference<DirectoryLimit>('roster:limit',()=>25);
 const result=useLoad(()=>attendanceApi.roster(branchId,date,{search:query,cursor:stack.at(-1),limit}),branchId+'|'+date+'|'+query+'|'+(stack.at(-1)??'')+'|'+limit,onUnauthorized);
 useDebouncedSearch(search,query,value=>{setQuery(value);setStack([null]);},!selected);
 const refresh=()=>{setSelected(null);setSaved(false);result.reload();};
 if(selected&&result.data)return <RosterEditor key={selected.id+'|'+selected.version} me={me} row={selected} page={result.data} onBack={()=>setSelected(null)} onSaved={()=>{setSelected(null);setSaved(true);result.reload();}} onRefresh={refresh} onUnauthorized={onUnauthorized}/>;
 return <main className="workspace-content enterprise-admin attendance-content roster-records"><Title title="Roster & schedules" subtitle={result.data?result.data.branchName+' · '+displayBusinessDate(date):displayBusinessDate(date)} back={onBack}/><RosterSteps current={3}/>{saved&&<p className="attendance-confirmed" role="status">Schedule saved.</p>}
 <DirectorySearchToolbar value={search} onChange={setSearch} onCommit={()=>{if(search.trim()!==query){setQuery(search.trim());setStack([null]);}}}><DirectoryControls limit={limit} busy={result.busy} onLimit={v=>{setLimit(v);setStack([null]);}}/><button type="button" className="secondary-button" onClick={onChangeDate}>Change business date</button><button type="button" className="secondary-button" disabled={result.busy} onClick={refresh}>Refresh</button></DirectorySearchToolbar>
 {result.busy?<Busy/>:result.error?<Retry error={result.error} reload={refresh}/>:result.data?.items.length?<DirectoryTable label="Roster records" rows={result.data.items} columns={[
 {key:'name',label:'Employee',primary:true,render:row=><DirectoryRecordName name={row.name} avatar onOpen={()=>setSelected(row)}/>},
 {key:'status',label:'Schedule',render:row=><><RecordStatusBadge label={row.scheduled===null?'Not configured':row.scheduled?'Scheduled':'Not scheduled'} tone={row.scheduled===null?'neutral':row.scheduled?'success':'neutral'}/>{row.automatic&&<small className="directory-secondary">Automatic</small>}</>},
 {key:'start',label:'Start time',render:row=>row.startTime??'—'},
 {key:'actions',label:'Actions',render:row=><DirectoryRowAction label="View" onClick={()=>setSelected(row)}/>}
 ]}><Pager count={result.data.items.length} pageNumber={stack.length} busy={result.busy} previous={stack.length>1} next={!!result.data.nextCursor} onPrevious={()=>setStack(v=>v.slice(0,-1))} onNext={()=>result.data?.nextCursor&&setStack(v=>[...v,result.data!.nextCursor])}/></DirectoryTable>:<><Empty title="No eligible employees" copy="No permitted employees match the current workplace and filters."/>{stack.length>1&&<button type="button" className="secondary-button" onClick={()=>setStack(v=>v.slice(0,-1))}>Previous page</button>}</>}</main>;
}
function Roster({branchId,me,onNavigate,onUnauthorized}:Props&{branchId:string}){
 const today=()=>{const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());const get=(k:string)=>parts.find(p=>p.type===k)?.value;return get('year')+'-'+get('month')+'-'+get('day');};
 const [draft,setDraft]=useState(today),[date,setDate]=useState(''),back=()=>onNavigate(root+'/roster');
 if(date)return <RosterRecords key={branchId+'|'+date} branchId={branchId} date={date} me={me} onUnauthorized={onUnauthorized} onChangeDate={()=>setDate('')} onBack={back}/>;
 return <FormPage size="compact" className="attendance-content"><Title title="Roster & schedules" subtitle="Choose the date to review employee schedules." back={back}/><FormPanel><RosterSteps current={2}/><form className="enterprise-filter-panel roster-selection-panel roster-date-panel centered-form-body" onSubmit={e=>{e.preventDefault();if(draft)setDate(draft);}}><Field id="businessDate" label="Business date"><input id="businessDate" className="admin-input" required type="date" value={draft} onChange={e=>setDraft(e.target.value)}/></Field><button type="submit" className="primary-button" disabled={!draft}>View roster</button><p className="roster-selection-note">Schedules are configured for the selected date only.</p></form></FormPanel></FormPage>;
}
export function AttendanceSetup(props:Props){
 const {path,me,onNavigate}=props,parts=path.split('/').filter(Boolean);
 const purpose:Purpose=parts[1]==='roster'?'roster':parts[1]==='settings'?'settings':can(me,ATT.settingsView)?'settings':'roster';
 const branchId=parts[2],allowed=can(me,purpose==='settings'?ATT.settingsView:ATT.rosterView);
 if(!allowed||parts.length>3||(parts[1]&&parts[1]!=='settings'&&parts[1]!=='roster')||(branchId&&!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(branchId)))return <main className="workspace-content enterprise-admin attendance-content"><Title title="Access unavailable" back={()=>onNavigate(root)}/><p role="alert">This attendance action is not available with your current access.</p></main>;
 if(!branchId)return <Branches key={purpose+'|'+(props.workingLocation?.id??'')} {...props} purpose={purpose}/>;
 return purpose==='settings'?<Settings {...props} branchId={branchId}/>:<Roster {...props} branchId={branchId}/>;
}
