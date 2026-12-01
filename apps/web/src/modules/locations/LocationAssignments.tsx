import {LoadingLabel} from '../../shared/Loading.tsx';
import {useEffect,useState} from 'react';
import type {AuthMe,GrantView,GrantInput,GrantOption} from '@beaha/contracts';
import {Alert,Busy,Title,Footer,UnknownActions,useLogicalMutation,useUnsavedDraft,notice} from '../identity/AdminShared.tsx';
import type {Notice} from '../identity/AdminShared.tsx';
import {L,locationApi,scopeUnavailable,assignmentNeedsRefresh} from './location-api.ts';
import './locations.css';
type Props={me:AuthMe;id:string;onNavigate:(path:string)=>void;onUnauthorized:()=>void};
const back=(id:string)=>'/administration/users/'+id;
function Editor({data,me,id,onNavigate,onUnauthorized,onRefresh}:Props&{data:GrantView;onRefresh:()=>void}){
 const all=[...data.branches,...data.warehouses],initial=all.filter(x=>x.assigned).map(x=>x.id);
 const [selected,setSelected]=useState(initial),[review,setReview]=useState(false);
 const add=all.filter(x=>selected.includes(x.id)&&!x.assigned),remove=all.filter(x=>!selected.includes(x.id)&&x.assigned);
 const clearDraft=useUnsavedDraft(add.length>0||remove.length>0);
 const mutation=useLogicalMutation<Omit<GrantInput,'requestKey'>>(L.assign,async p=>({resultRef:(await locationApi.saveGrants(id,p,me.csrfToken)).userId}),ref=>{clearDraft();onNavigate(back(ref));},onUnauthorized,me.user.id,id,locationApi.operation);
 const stale=assignmentNeedsRefresh(mutation.error);
 function group(title:string,items:GrantOption[]){return <section className="workspace-card admin-form"><h2>{title}</h2>{items.length?items.map(x=><label className="admin-check" key={x.id}><input type="checkbox" checked={selected.includes(x.id)} disabled={mutation.locked||(!x.active&&!x.assigned)} onChange={e=>{setReview(false);setSelected(v=>e.target.checked?[...v,x.id]:v.filter(i=>i!==x.id));}}/>{x.name}{!x.active&&' — inactive, historical access'}</label>):<p>No permitted locations in this group.</p>}</section>;}
 if(stale)return <main className="workspace-content"><Title title="Review assignments again" back={()=>onNavigate('/administration/users')}/><section className="workspace-card admin-form"><p role="alert">Assignments or your access have changed. Refresh the current selection and review it again before saving.</p><button className="primary-button" onClick={onRefresh}>Refresh current assignments</button></section></main>;
 if(scopeUnavailable(mutation.error))return <main className="workspace-content"><Title title="Access unavailable" back={()=>onNavigate('/administration/users')}/><p role="alert">Your current assignment access could not be confirmed. Return to the user list and review available accounts.</p></main>;
 return <><main className="workspace-content"><Title title="Location assignments" subtitle={data.userName} back={()=>onNavigate(back(id))}/><p className="workspace-note">Choose independent branch and warehouse access. Only locations you can manage are displayed. Saving affects only this reviewed selection.</p>{all.some(x=>!x.active)&&<p className="workspace-note">Existing inactive grants may be removed when authorized. New inactive grants cannot be added.</p>}<Alert value={mutation.error}/>
 {!review?<div className="location-grant-grid">{group('Branches',data.branches)}{group('Warehouses',data.warehouses)}</div>:<section className="workspace-card admin-form"><h2>Review changes</h2><p>Grant access: {add.length?add.map(x=>x.name).join(', '):'None'}</p><p>Revoke access: {remove.length?remove.map(x=>x.name).join(', '):'None'}</p><p>Unchanged: {all.filter(x=>x.assigned&&selected.includes(x.id)).map(x=>x.name).join(', ')||'None'}</p><p>Other assignments remain unchanged. Current access is rechecked before saving.</p></section>}
 <UnknownActions mutation={mutation}/></main>
 <Footer>{!review?<><button className="primary-button" disabled={(!add.length&&!remove.length)||mutation.locked} onClick={()=>setReview(true)}>Review changes</button><button className="secondary-button" disabled={mutation.locked} onClick={()=>onNavigate(back(id))}>Cancel</button></>:<><button className="primary-button" disabled={mutation.locked} onClick={()=>mutation.submit({locationIds:selected,expectedRevision:data.revision,expectedManageableFingerprint:data.manageableFingerprint})}><LoadingLabel active={mutation.state==='pending'}>{mutation.state==='pending'?'Saving…':'Confirm assignments'}</LoadingLabel></button><button className="secondary-button" disabled={mutation.locked} onClick={()=>setReview(false)}>Edit selection</button></>}</Footer></>;
}
export function LocationAssignments(props:Props){
 const {me,id,onUnauthorized,onNavigate}=props,[data,setData]=useState<GrantView|null>(null),[error,setError]=useState<Notice|null>(null),[busy,setBusy]=useState(true),[refresh,setRefresh]=useState(0);
 const allowed=me.deliveredActions.includes(L.assign)&&me.deliveredActions.includes('identity.users.view')&&me.user.id!==id;
 useEffect(()=>{if(!allowed)return;let alive=true;setBusy(true);setData(null);setError(null);void locationApi.grants(id).then(v=>{if(alive)setData(v);}).catch(e=>{if(alive){const n=notice(e);setError(n);if(n.status===401)onUnauthorized();}}).finally(()=>{if(alive)setBusy(false);});return()=>{alive=false;};},[id,refresh,allowed]);
 if(!allowed)return <main className="workspace-content"><Title title="Access denied" back={()=>onNavigate(back(id))}/><p role="alert">You cannot change location assignments for this account.</p></main>;
 if(!data)return <main className="workspace-content"><Title title="Location assignments" back={()=>onNavigate(back(id))}/><Alert value={error}/>{busy?<Busy/>:<button className="secondary-button" onClick={()=>setRefresh(v=>v+1)}>Refresh</button>}</main>;
 return <Editor key={data.manageableFingerprint+':'+data.revision} {...props} data={data} onRefresh={()=>setRefresh(v=>v+1)}/>;
}
