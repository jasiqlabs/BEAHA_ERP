import {useEffect,useState} from 'react';
import type {AuthMe,EmployeePortalSelf} from '@beaha/contracts';
import {Alert,Busy,Title,ReadField,notice} from '../identity/AdminShared.tsx';
import type {Notice} from '../identity/AdminShared.tsx';
import {read,record,string} from '../identity/admin-api.ts';
export function EmployeePortal({me,onUnauthorized}:{me:AuthMe;onUnauthorized:()=>void}){
 const allowed=me.deliveredActions.includes('employees.portal.access'),[generation,setGeneration]=useState(0);
 const [state,setState]=useState<{data:EmployeePortalSelf|null;error:Notice|null;busy:boolean}>({data:null,error:null,busy:true});
 useEffect(()=>{let live=true;setState({data:null,error:null,busy:allowed});if(allowed)void read('/employees/portal').then(v=>{const x=record(v);return {name:string(x.name),branchName:string(x.branchName)};}).then(data=>{if(live)setState({data,error:null,busy:false});}).catch(e=>{if(live){const error=notice(e);setState({data:null,error,busy:false});if(error.status===401)onUnauthorized();}});return()=>{live=false;};},[allowed,generation,me.policyVersion]);
 return <main className="workspace-content"><Title title="Employee portal"/>{!allowed?<section className="workspace-card"><h2>Employee portal access unavailable</h2><p>Contact your administrator to review your employee profile and assigned branch.</p></section>:state.busy?<Busy/>:state.error?<><Alert value={state.error}/><button className="secondary-button" onClick={()=>{setState({data:null,error:null,busy:true});setGeneration(n=>n+1);}}>Refresh access</button></>:state.data?<section className="workspace-card admin-form"><h2>Employee access</h2><ReadField label="Employee" value={state.data.name}/><ReadField label="Assigned branch" value={state.data.branchName}/><p>Employee portal access is available.</p></section>:null}</main>;
}
