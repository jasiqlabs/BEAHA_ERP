import {useEffect,useRef,useState} from 'react';
import type {AuthMe,AttendanceMarkContext,AttendanceMarkInput,AttendanceMarkResult,AttendancePosition,AttendanceSelfieStage} from '@beaha/contracts';
import {Alert,Busy,Footer,Title,ReadField,UnknownActions,notice,useLogicalMutation,hasLogicalOperation,useUnsavedDraft} from '../identity/AdminShared.tsx';
import type {Notice} from '../identity/AdminShared.tsx';
import {attendanceMarkApi,displayBusinessDate,displayAttendanceTime,OWN_MARK,OWN_CLOCK_OUT,validSelfie} from './attendance-mark-api.ts';
import {LoadingLabel} from '../../shared/Loading.tsx';
import {WorkspaceIcon} from '../../shared/WorkspaceIcon.tsx';
import {RecordStatusBadge} from '../../shared/DirectoryTable.tsx';
import './attendance.css';
type Props={me:AuthMe;onNavigate:(path:string)=>void;onUnauthorized:()=>void};
const denied=(n:Notice|null)=>!!n&&[401,403].includes(n.status??0);
const canMark=(me:AuthMe)=>me.deliveredActions.includes(OWN_MARK)&&me.deliveredActions.includes('employees.portal.access');
function stop(stream:MediaStream|null){stream?.getTracks().forEach(track=>track.stop());}
function MarkForm({me,context,onRefresh,onUnauthorized,onNavigate}:Props&{context:AttendanceMarkContext;onRefresh:()=>void}){
 const [file,setFile]=useState<Blob|null>(null),[preview,setPreview]=useState(''),[stage,setStage]=useState<AttendanceSelfieStage|null>(null),[uploading,setUploading]=useState(false),[position,setPosition]=useState<AttendancePosition|null>(null),[locating,setLocating]=useState(false),[camera,setCamera]=useState(false),[cameraLoading,setCameraLoading]=useState(false),[confirming,setConfirming]=useState(false),[error,setError]=useState<Notice|null>(null),[result,setResult]=useState<AttendanceMarkResult|null>(null);
 const video=useRef<HTMLVideoElement>(null),stream=useRef<MediaStream|null>(null),fileInput=useRef<HTMLInputElement>(null),live=useRef(true),sequence=useRef(0),locationSequence=useRef(0),cameraSequence=useRef(0),uploadBusy=useRef(false),confirmed=useRef<AttendanceMarkResult|null>(null);
 const [event]=useState(()=>hasLogicalOperation(me.user.id,OWN_MARK,'own-attendance')?'CLOCK_IN' as const:hasLogicalOperation(me.user.id,OWN_CLOCK_OUT,'own-attendance')||context.clockOutAllowed?'CLOCK_OUT' as const:'CLOCK_IN' as const);
 const clockOut=event==='CLOCK_OUT',eventLabel=clockOut?'Clock out':'Clock in',action=clockOut?OWN_CLOCK_OUT:OWN_MARK;
 useUnsavedDraft(!result&&(!!file||!!stage||uploading||!!position||locating||camera||cameraLoading||confirming));
 const mutation=useLogicalMutation<Omit<AttendanceMarkInput,'requestKey'>>(action,async body=>{const r=await attendanceMarkApi.mark(body,me.csrfToken,event);confirmed.current=r;return r;},()=>{if(confirmed.current)setResult(confirmed.current);setConfirming(false);setPosition(null);setStage(null);setFile(null);},onUnauthorized,me.user.id,'own-attendance',async(key,action)=>{const r=await attendanceMarkApi.operation(key,action);confirmed.current=r;return r;},n=>n.code==='ATTENDANCE_UNAVAILABLE');
 const ready=canMark(me)&&(clockOut?context.clockOutAllowed===true&&context.markState==='MARKED'&&!context.clockedOutAt:context.allowedActions.includes(OWN_MARK)&&context.markState==='NOT_MARKED');
 const stale=['WORKING_DAY_CHANGED','STALE_RECORD','ATTENDANCE_ALREADY_MARKED','ALREADY_CLOCKED_OUT','CLOCK_IN_REQUIRED','CLOCK_OUT_SCOPE_CHANGED'].includes((mutation.error??error)?.code??'');
 const blocked=mutation.locked||uploading||locating||cameraLoading;
 useEffect(()=>{live.current=true;return()=>{live.current=false;sequence.current++;locationSequence.current++;cameraSequence.current++;stop(stream.current);stream.current=null;};},[]);
 useEffect(()=>{if(!file){setPreview('');return;}const url=URL.createObjectURL(file);setPreview(url);return()=>URL.revokeObjectURL(url);},[file]);
 useEffect(()=>{if(video.current&&stream.current)video.current.srcObject=stream.current;},[camera]);
 useEffect(()=>{function hidden(){if(document.visibilityState!=='hidden')return;cameraSequence.current++;stop(stream.current);stream.current=null;setCamera(false);setCameraLoading(false);locationSequence.current++;setLocating(false);setPosition(null);setConfirming(false);}document.addEventListener('visibilitychange',hidden);return()=>document.removeEventListener('visibilitychange',hidden);},[]);
 useEffect(()=>{if(mutation.error?.field==='geo')setPosition(null);if(mutation.error?.code==='SELFIE_UNAVAILABLE')setStage(null);if(mutation.error)setConfirming(false);},[mutation.error]);
 function cancelCamera(){cameraSequence.current++;stop(stream.current);stream.current=null;setCamera(false);setCameraLoading(false);}
 function clearError(){setError(null);mutation.clearError();}
 async function upload(blob:Blob){
  if(!ready||mutation.locked||stale||uploadBusy.current)return;
  if(!validSelfie(blob)){cancelCamera();setFile(null);setStage(null);setConfirming(false);mutation.clearError();setError({message:'Choose a supported JPEG or PNG selfie, up to 5 MB. No image is selected.'});return;}
  cancelCamera();setFile(blob);setStage(null);setConfirming(false);clearError();const ticket=++sequence.current;uploadBusy.current=true;setUploading(true);
  try{const uploaded=await attendanceMarkApi.stage(blob,me.csrfToken,event);if(live.current&&ticket===sequence.current)setStage(uploaded);}
  catch(e){if(live.current&&ticket===sequence.current){const n=notice(e);setError(n);if(n.status===401)onUnauthorized();}}
  finally{uploadBusy.current=false;if(live.current&&ticket===sequence.current)setUploading(false);}
 }
 async function openCamera(){
  if(blocked||stale||!ready)return;clearError();const ticket=++cameraSequence.current;setCameraLoading(true);
  try{
   if(!navigator.mediaDevices?.getUserMedia)throw new Error('camera');
   const media=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:'user',width:{ideal:1280},height:{ideal:720}}});
   if(!live.current||ticket!==cameraSequence.current){stop(media);return;}
   stop(stream.current);stream.current=media;setCamera(true);
  }catch{if(live.current&&ticket===cameraSequence.current)setError({message:'Camera unavailable. Allow camera access or choose an existing selfie image.'});}
  finally{if(live.current&&ticket===cameraSequence.current)setCameraLoading(false);}
 }
 function capture(){
  const v=video.current;if(!v||!v.videoWidth||!v.videoHeight){setError({message:'Camera is not ready. Try capturing again.'});return;}
  const scale=Math.min(1,2048/Math.max(v.videoWidth,v.videoHeight)),canvas=document.createElement('canvas');
  canvas.width=Math.max(1,Math.round(v.videoWidth*scale));canvas.height=Math.max(1,Math.round(v.videoHeight*scale));const c=canvas.getContext('2d');if(!c){setError({message:'The camera image could not be captured.'});return;}
  const ticket=cameraSequence.current;c.drawImage(v,0,0,canvas.width,canvas.height);canvas.toBlob(blob=>{if(!live.current||ticket!==cameraSequence.current)return;if(blob)void upload(blob);else setError({message:'The camera image could not be captured.'});},'image/jpeg',0.85);
 }
 function locate(){
  if(blocked||stale||!ready||!context.geofenceRequired)return;
  clearError();setPosition(null);setConfirming(false);const ticket=++locationSequence.current;setLocating(true);
  if(!navigator.geolocation){setLocating(false);setError({message:'Location is unavailable. Allow location access in your browser and try again.'});return;}
  navigator.geolocation.getCurrentPosition(p=>{if(!live.current||ticket!==locationSequence.current)return;setLocating(false);const {latitude,longitude,accuracy}=p.coords;if(!Number.isFinite(latitude)||Math.abs(latitude)>90||!Number.isFinite(longitude)||Math.abs(longitude)>180||!Number.isFinite(accuracy)||accuracy<0){setError({message:'Improve location accuracy and try again.'});return;}setPosition({latitude,longitude,accuracyM:accuracy});},()=>{if(!live.current||ticket!==locationSequence.current)return;setLocating(false);setPosition(null);setError({message:'Location permission needed. Allow location access in your browser, then check again.'});},{enableHighAccuracy:true,maximumAge:0,timeout:15000});
 }
 function submit(){
  if(!ready||blocked||stale||!stage||(context.geofenceRequired&&!position))return;
  clearError();mutation.submit({stageId:stage.stageId,expectedBusinessDate:context.businessDate,settingsVersion:context.settingsVersion,...(context.geofenceRequired&&position?{geo:position}:{})});
 }
 if(denied(error)||denied(mutation.error))return <main className="workspace-content enterprise-admin attendance-content"><Title title="Attendance access unavailable"/><Alert value={error??mutation.error}/><button className="secondary-button" onClick={onRefresh}>Refresh access</button></main>;
 const date=result?.resultDate??context.businessDate,sameDate=date===context.businessDate;
 const recordedIn=clockOut?(sameDate?context.markedAt:null):result?.markedAt??context.markedAt;
 const recordedOut=clockOut?result?.markedAt??(sameDate?context.clockedOutAt:null):sameDate?context.clockedOutAt:null;
 const summary=!!result||(!ready&&context.markState==='MARKED');
 if(summary)return <main className="workspace-content enterprise-admin attendance-content attendance-receipt-page"><Title title={recordedOut?'Clock-out recorded':'Clock-in recorded'} subtitle={'Confirmed · '+displayBusinessDate(date)}/><nav className="attendance-tabs" aria-label="Attendance sections">{me.deliveredActions.includes('attendance.records.view')&&<button className="secondary-button" onClick={()=>onNavigate('/attendance/records')}>Attendance records</button>}{me.deliveredActions.includes('attendance.settings.view')&&<button className="secondary-button" onClick={()=>onNavigate('/attendance/settings')}>Workplace settings</button>}{me.deliveredActions.includes('attendance.roster.view')&&<button className="secondary-button" onClick={()=>onNavigate('/attendance/roster')}>Roster</button>}{me.deliveredActions.includes('attendance.own.history')&&<button className="secondary-button" onClick={()=>onNavigate('/attendance/history')}>My history</button>}</nav><section className="workspace-card attendance-receipt-card" aria-label="Attendance confirmation"><div className="roster-section-head"><span className="roster-section-badge"><WorkspaceIcon name="checkCircle"/></span><div className="attendance-receipt-title"><h2>{recordedOut?'Daily attendance complete':'Clock-in confirmed'}</h2><p className="roster-section-sub">{context.branchName} · {displayBusinessDate(date)}</p></div><RecordStatusBadge label="Present" tone="success"/></div><div className="attendance-receipt-grid"><div className="roster-readonly-field"><span className="roster-field-label">Employee</span><div className="roster-readonly-box roster-readonly-icon"><WorkspaceIcon name="user"/><strong>{context.employeeName}</strong></div></div><div className="roster-readonly-field"><span className="roster-field-label">Status</span><div className="roster-readonly-box roster-readonly-icon"><WorkspaceIcon name="checkCircle"/><span>Present</span></div></div><div className="roster-readonly-field"><span className="roster-field-label">Clock-in</span><div className="roster-readonly-box roster-readonly-icon"><WorkspaceIcon name="clock"/><span>{recordedIn?displayAttendanceTime(recordedIn):'See attendance history'}</span></div></div><div className="roster-readonly-field"><span className="roster-field-label">Clock-out</span><div className="roster-readonly-box roster-readonly-icon"><WorkspaceIcon name="history"/><span>{recordedOut?displayAttendanceTime(recordedOut):sameDate?'Not recorded':'See attendance history'}</span></div></div></div><UnknownActions mutation={mutation}/><Alert value={mutation.error}/>{!recordedOut&&!result&&context.markState==='MARKED'&&!context.clockOutAllowed&&!mutation.locked&&<p className="workspace-note">Clock-out is not available for this working day. Contact your administrator if needed.</p>}<div className="attendance-receipt-actions"><button className="secondary-button attendance-toolbar-btn" disabled={mutation.locked} onClick={onRefresh}><WorkspaceIcon name={!clockOut&&result&&sameDate?'clock':'refresh'}/><span>{!clockOut&&result&&sameDate?'Continue to clock out':'Refresh attendance'}</span></button>{me.deliveredActions.includes('attendance.own.history')&&<button className="primary-button attendance-toolbar-btn" onClick={()=>onNavigate('/attendance/history')}><WorkspaceIcon name="history"/><span>View my history</span></button>}</div></section></main>;
 return <><main className="workspace-content enterprise-admin attendance-content"><Title title={camera?'Capture selfie':confirming?'Confirm '+eventLabel.toLowerCase()+'?':stage?'Review selfie':!ready&&mutation.locked?'Resolve previous attendance request':eventLabel} subtitle={context.branchName+' · '+displayBusinessDate(context.businessDate)}/>
 <nav className="attendance-tabs" aria-label="Attendance sections">{me.deliveredActions.includes('attendance.records.view')&&<button className="secondary-button" onClick={()=>onNavigate('/attendance/records')}>Attendance records</button>}{me.deliveredActions.includes('attendance.settings.view')&&<button className="secondary-button" onClick={()=>onNavigate('/attendance/settings')}>Workplace settings</button>}{me.deliveredActions.includes('attendance.roster.view')&&<button className="secondary-button" onClick={()=>onNavigate('/attendance/roster')}>Roster</button>}{me.deliveredActions.includes('attendance.own.history')&&<button className="secondary-button" onClick={()=>onNavigate('/attendance/history')}>My history</button>}</nav>
 <section className="workspace-card attendance-summary-strip" aria-label="Attendance status overview">
  <div className="attendance-stat-item"><span className="attendance-stat-icon" aria-hidden="true"><WorkspaceIcon name="user"/></span><ReadField label="Employee" value={context.employeeName}/></div>
  <div className="attendance-stat-item"><span className="attendance-stat-icon" aria-hidden="true"><WorkspaceIcon name="checkCircle"/></span><ReadField label="Today's attendance" value={<RecordStatusBadge label={context.markState==='MARKED'?'Clocked in':'Not marked yet'} tone={context.markState==='MARKED'?'success':'warning'}/>}/></div>
  {context.markedAt&&<div className="attendance-stat-item"><span className="attendance-stat-icon" aria-hidden="true"><WorkspaceIcon name="clock"/></span><ReadField label="Clock-in" value={displayAttendanceTime(context.markedAt)}/></div>}
  <div className="attendance-stat-item"><span className="attendance-stat-icon" aria-hidden="true"><WorkspaceIcon name="calendar"/></span><ReadField label="Work start" value={context.workStart??'Not configured'}/></div>
  <div className="attendance-stat-item"><span className="attendance-stat-icon" aria-hidden="true"><WorkspaceIcon name="location"/></span><ReadField label="Location check" value={!context.geofenceRequired?'Not required':position?'Ready for server validation':'Permission required'}/></div>
 </section>
 {!ready&&!mutation.locked?<section className="workspace-card"><p>Selfie attendance is temporarily unavailable. Contact your administrator.</p><button className="secondary-button" onClick={onRefresh}>Refresh attendance</button></section>:null}
 {ready&&<div className="attendance-mark-workspace">
 <section className="workspace-card attendance-selfie"><h2><WorkspaceIcon name="camera"/><span>{camera?'Camera preview':'Take your selfie'}</span></h2>
 {camera?<><video ref={video} autoPlay playsInline muted aria-label="Live camera preview"/><p>Capture first, then review and confirm.</p><div className="admin-actions"><button className="primary-button" disabled={blocked} onClick={capture}>Capture image</button><button className="secondary-button" onClick={cancelCamera}>Cancel camera</button></div></>:<><div className="attendance-selfie-dropzone">{preview?<img src={preview} alt="Your selected private selfie preview"/>:<span className="attendance-selfie-placeholder" aria-hidden="true"><WorkspaceIcon name="camera"/></span>}<p role={uploading?'status':undefined}><LoadingLabel active={uploading}>{uploading?'Uploading selfie…':stage?'Image ready. '+eventLabel+' has not been recorded.':file?'Image not confirmed. Retry upload.':'Choose a JPEG or PNG selfie, up to 5 MB.'}</LoadingLabel></p></div><div className="admin-actions"><button className="primary-button" disabled={blocked||stale||confirming} onClick={()=>void openCamera()}><WorkspaceIcon name="camera"/><LoadingLabel active={cameraLoading}>{cameraLoading?'Opening camera…':file?'Retake':'Use camera'}</LoadingLabel></button><button className="secondary-button" disabled={blocked||stale||confirming} onClick={()=>fileInput.current?.click()}><WorkspaceIcon name="upload"/><span>{file?'Replace image':'Upload selfie'}</span></button>{file&&!stage&&<button className="secondary-button" disabled={blocked||stale} onClick={()=>void upload(file)}>Retry upload</button>}</div><input ref={fileInput} type="file" accept="image/jpeg,image/png" aria-label="Choose selfie image" hidden onChange={e=>{const f=e.target.files?.[0];e.target.value='';if(f)void upload(f);}}/></>}
 </section>
 {!camera&&!stale&&<section className="workspace-card attendance-ready-card" aria-label="Submit attendance">
  <span className="attendance-ready-badge" aria-hidden="true"><WorkspaceIcon name="clock"/></span>
  <h2>{confirming?'Confirm '+eventLabel.toLowerCase()+'?':'Ready to '+eventLabel.toLowerCase()+'?'}</h2>
  <p>{confirming?'Your date and time will be recorded by the server on confirmation. The selfie is private and only authorized staff can view it.':stage?'Selfie verified. Click below to record your attendance.':context.geofenceRequired&&!position?'Upload your selfie and check your location to continue.':'Upload or capture your selfie to enable '+eventLabel.toLowerCase()+'.'}</p>
  <div className="attendance-ready-actions">
   <button className="primary-button" disabled={blocked||!stage||(context.geofenceRequired&&!position)} onClick={()=>confirming?submit():setConfirming(true)}><LoadingLabel active={mutation.state==='pending'}>{mutation.state==='pending'?'Recording…':confirming?'Confirm':eventLabel}</LoadingLabel></button>
   {confirming&&<button className="secondary-button" disabled={blocked} onClick={()=>setConfirming(false)}>Cancel</button>}
  </div>
 </section>}
 </div>}
 {ready&&context.geofenceRequired&&!camera&&<section className="workspace-card attendance-location-card"><h2><WorkspaceIcon name="location"/><span>Location</span></h2><p>{position?'Location obtained. Your workplace will be validated by the server when confirming.':'Allow location access to validate your assigned workplace.'}</p><button className="secondary-button" disabled={blocked||stale||confirming} onClick={locate}><LoadingLabel active={locating}>{locating?'Checking location…':position?'Check location again':'Check location'}</LoadingLabel></button></section>}
 <Alert value={error??mutation.error}/>{stale&&<button className="secondary-button" onClick={onRefresh}>Refresh attendance</button>}<UnknownActions mutation={mutation}/></main></>;
}
export function AttendanceMark(props:Props){
 return <AttendanceMarkScreen key={props.me.user.id+'|'+props.me.policyVersion} {...props}/>;
}
function AttendanceMarkScreen(props:Props){
 const [revision,setRevision]=useState(0),[state,setState]=useState<{data:AttendanceMarkContext|null;error:Notice|null;busy:boolean}>({data:null,error:null,busy:true});
 const allowed=canMark(props.me);
 useEffect(()=>{let live=true;setState({data:null,error:null,busy:allowed});if(allowed)void attendanceMarkApi.context().then(data=>{if(live)setState({data,error:null,busy:false});}).catch(e=>{if(live){const error=notice(e);setState({data:null,error,busy:false});if(error.status===401)props.onUnauthorized();}});return()=>{live=false;};},[allowed,revision,props.me.policyVersion]);
 const refresh=()=>{setState({data:null,error:null,busy:true});setRevision(n=>n+1);};
 if(!allowed)return <main className="workspace-content enterprise-admin attendance-content"><Title title="Attendance access unavailable"/><p role="alert">Contact your administrator to review employee attendance access.</p></main>;
 if(!state.data)return <main className="workspace-content enterprise-admin attendance-content"><Title title="Clock in / out"/>{state.busy?<Busy/>:<><Alert value={state.error}/><button className="secondary-button" onClick={refresh}>Refresh attendance</button></>}</main>;
 return <MarkForm key={revision+'|'+state.data.businessDate+'|'+state.data.settingsVersion} {...props} context={state.data} onRefresh={refresh}/>;
}

/** Read-only attendance-owned self-service overview. The mark screen remains the mutation owner. */
export function AttendancePortalSummary({me,onUnauthorized}:Pick<Props,'me'|'onUnauthorized'>){
 const allowed=canMark(me),[revision,setRevision]=useState(0);
 const [state,setState]=useState<{data:AttendanceMarkContext|null;error:Notice|null;busy:boolean}>({data:null,error:null,busy:true});
 useEffect(()=>{let live=true;setState({data:null,error:null,busy:allowed});if(allowed)void attendanceMarkApi.context().then(data=>{if(live)setState({data,error:null,busy:false});}).catch(e=>{if(live){const error=notice(e);setState({data:null,error,busy:false});if(error.status===401)onUnauthorized();}});return()=>{live=false;};},[allowed,revision,me.policyVersion,me.user.id]);
 if(!allowed)return null;
 return <section className="workspace-card employee-attendance-summary" aria-label="Today's attendance"><div className="employee-attendance-header"><h2><WorkspaceIcon name="calendar"/><span>Today's attendance</span></h2>{state.data&&<RecordStatusBadge label={state.data.clockedOutAt?'Clocked out':state.data.markState==='MARKED'?'Clocked in':'Not yet marked'} tone={state.data.clockedOutAt?'neutral':state.data.markState==='MARKED'?'success':'warning'}/>}</div>{state.busy?<Busy message="Loading today's attendance…"/>:state.error?<><Alert value={state.error}/><button type="button" className="secondary-button" onClick={()=>setRevision(n=>n+1)}>Refresh attendance</button></>:state.data?<><div className="employee-attendance-grid"><div className="employee-attendance-stat"><strong className="employee-attendance-status">{state.data.clockedOutAt?'Clocked out':state.data.markState==='MARKED'?'Clocked in':'Not yet marked'}</strong><p className="workspace-note">{displayBusinessDate(state.data.businessDate)} · {state.data.branchName}</p></div><div className="employee-attendance-stat"><WorkspaceIcon name="clock"/><ReadField label="Clock-in" value={state.data.markedAt?displayAttendanceTime(state.data.markedAt):'Not recorded'}/></div><div className="employee-attendance-stat"><WorkspaceIcon name="history"/><ReadField label="Clock-out" value={state.data.clockedOutAt?displayAttendanceTime(state.data.clockedOutAt):'Not recorded'}/></div><div className="employee-attendance-stat"><WorkspaceIcon name="building"/><ReadField label="Working start" value={state.data.workStart??'Not configured'}/></div></div></>:null}</section>;
}
