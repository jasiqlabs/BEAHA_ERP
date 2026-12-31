import {useEffect,useState} from 'react';
import type {ReactNode} from 'react';
import type {AuthMe,EmployeePortalSelf} from '@beaha/contracts';
import {Alert,Busy,Title,ReadField,notice} from '../identity/AdminShared.tsx';
import type {Notice} from '../identity/AdminShared.tsx';
import {read,record,string} from '../identity/admin-api.ts';
import {WorkspaceIcon} from '../../shared/WorkspaceIcon.tsx';
import '../attendance/attendance.css';
export function EmployeePortal({me,onUnauthorized,onNavigate,attendanceSummary}:{me:AuthMe;onUnauthorized:()=>void;onNavigate:(path:string)=>void;attendanceSummary?:ReactNode}){
 const allowed=me.deliveredActions.includes('employees.portal.access'),[generation,setGeneration]=useState(0);
 const [state,setState]=useState<{data:EmployeePortalSelf|null;error:Notice|null;busy:boolean}>({data:null,error:null,busy:true});
 useEffect(()=>{let live=true;setState({data:null,error:null,busy:allowed});if(allowed)void read('/employees/portal').then(v=>{const x=record(v);return {name:string(x.name),branchName:string(x.branchName)};}).then(data=>{if(live)setState({data,error:null,busy:false});}).catch(e=>{if(live){const error=notice(e);setState({data:null,error,busy:false});if(error.status===401)onUnauthorized();}});return()=>{live=false;};},[allowed,generation,me.policyVersion]);
 return <main className="workspace-content enterprise-admin attendance-content employee-portal-page"><Title title="Employee portal" subtitle="Welcome to your employee dashboard"/>{!allowed?<section className="workspace-card"><h2>Employee portal access unavailable</h2><p>Contact your administrator to review your employee profile and assigned workplace.</p></section>:state.busy?<Busy message="Loading employee portal…"/>:state.error?<><Alert value={state.error}/><button className="secondary-button" onClick={()=>{setState({data:null,error:null,busy:true});setGeneration(n=>n+1);}}>Refresh access</button></>:state.data?<div className="employee-portal-stack">
 <section className="workspace-card employee-portal-hero" aria-label="Employee profile overview">
  <div className="employee-portal-identity">
   <span className="employee-portal-avatar" aria-hidden="true"><WorkspaceIcon name="user"/></span>
   <div className="employee-portal-welcome">
    <h2>Welcome, {state.data.name}</h2>
    <ReadField label="Employee" value={state.data.name}/>
   </div>
  </div>
  <div className="employee-portal-workplace">
   <span className="employee-portal-workplace-icon" aria-hidden="true"><WorkspaceIcon name="building"/></span>
   <ReadField label="Assigned workplace" value={state.data.branchName}/>
  </div>
 </section>
 <div className="employee-portal-access" role="status"><WorkspaceIcon name="checkCircle"/><span>Employee portal access is available.</span></div>
 <nav className="employee-portal-links" aria-label="Employee portal sections">
  {me.deliveredActions.includes('attendance.own.mark')&&<button type="button" className="primary-button employee-portal-cta" onClick={()=>onNavigate('/attendance/mark')}><WorkspaceIcon name="clock"/><span>Clock in / out</span><WorkspaceIcon name="chevron"/></button>}
  {me.deliveredActions.includes('attendance.own.history')&&<button type="button" className="secondary-button employee-portal-cta" onClick={()=>onNavigate('/attendance/history')}><WorkspaceIcon name="calendar"/><span>Attendance history</span><WorkspaceIcon name="chevron"/></button>}
  {me.deliveredActions.includes('attendance.own.payslips')&&<button type="button" className="secondary-button employee-portal-cta" onClick={()=>onNavigate('/attendance/me/payslips')}><WorkspaceIcon name="receipt"/><span>My payslips</span><WorkspaceIcon name="chevron"/></button>}
 </nav>
 {attendanceSummary}
</div>:null}</main>;
}
