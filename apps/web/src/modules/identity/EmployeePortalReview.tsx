import {LoadingState} from '../../shared/Loading.tsx';
import {useEffect,useState} from 'react';
import type {EmployeePortalBinding,EmployeePortalReview,EmployeePortalReviewUser} from '@beaha/contracts';
import {array,bad,boolean,params,read,record,string} from './admin-api.ts';
import {Alert,Field,ReadField,notice} from './AdminShared.tsx';
import type {Notice} from './AdminShared.tsx';

export const PORTAL='employees.portal.access';
type Query={mode:'user-create'|'user-role'|'user-activate'|'role-grant'|'role-activate';userId?:string;roleId?:string};
function ref(v:unknown){const s=string(v);if(!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(s))return bad();return s;}
function revision(v:unknown,zero=false){const s=string(v);if(!(zero?/^(0|[1-9][0-9]{0,18})$/:/^[1-9][0-9]{0,18}$/).test(s)||BigInt(s)>9223372036854775807n)return bad();return s;}
function branches(v:unknown){const items=array(v,z=>{const x=record(z);return {id:ref(x.id),name:string(x.name)};});if(items.length>1000||new Set(items.map(x=>x.id)).size!==items.length)return bad();return items;}
export function parsePortalReview(v:unknown):EmployeePortalReview{
 const x=record(v),required=boolean(x.required),initialBranches=branches(x.initialBranches);
 const users=array(x.users,z=>{const u=record(z),state=u.profileState;
  if(state!=='NEW'&&state!=='ACTIVE'&&state!=='INACTIVE')return bad();
  const profileVersion=u.profileVersion===null?null:revision(u.profileVersion),currentBranchId=u.currentBranchId===null?null:ref(u.currentBranchId);
  if(state==='NEW'?(profileVersion!==null||currentBranchId!==null):(profileVersion===null||currentBranchId===null))return bad();
  return {id:ref(u.id),name:string(u.name),scopeRevision:revision(u.scopeRevision,true),profileVersion,profileState:state, currentBranchId,branches:branches(u.branches)} as EmployeePortalReviewUser;
 });
 if(users.length>1000||new Set(users.map(u=>u.id)).size!==users.length||users.reduce((sum,u)=>sum+u.branches.length,0)>10000||(!required&&(users.length||initialBranches.length)))return bad();
 return {required,initialBranches,users};
}
export function useEmployeePortalReview(query:Query|null,onUnauthorized:()=>void){
 const key=query?JSON.stringify(query):'', [generation,setGeneration]=useState(0),[state,setState]=useState<{key:string;data:EmployeePortalReview|null;error:Notice|null;busy:boolean}>({key:'',data:null,error:null,busy:false});
 const [draft,setDraft]=useState<{key:string;values:Record<string,string>;reviewed:boolean}>({key:'',values:{},reviewed:false});
 const token=key+'|'+generation;
 useEffect(()=>{
  if(!query){setState({key:token,data:null,error:null,busy:false});setDraft({key:token,values:{},reviewed:false});return;}let active=true;setState({key:token,data:null,error:null,busy:true});setDraft({key:token,values:{},reviewed:false});
  void read('/identity/employee-portal-review'+params(query)).then(parsePortalReview).then(data=>{if(active)setState({key:token,data,error:null,busy:false});}).catch(e=>{if(active){const n=notice(e);setState({key:token,data:null,error:n,busy:false});if(n.status===401)onUnauthorized();}});
  return()=>{active=false;};
 },[token]);
 const current=state.key===token?state:{data:null,error:null,busy:!!query},values=draft.key===token?draft.values:{},reviewed=draft.key===token&&draft.reviewed;
 const initial=query?.mode==='user-create',data=current.data;
 const initialBranchId=initial?values.initial:undefined;
 const complete=!!data&&data.required&&(initial?data.initialBranches.some(b=>b.id===initialBranchId):data.users.every(u=>u.profileState!=='INACTIVE'&&u.branches.some(b=>b.id===values[u.id])));
 const bindings:EmployeePortalBinding[]=data&&!initial&&complete?data.users.map(u=>({userId:u.id,branchId:values[u.id],expectedScopeRevision:u.scopeRevision,...(u.profileVersion!==null?{expectedProfileVersion:u.profileVersion}:{})})):[];
 const ready=!query||!!data&&(!data.required||(complete&&reviewed));
 return {...current,query,initial,values,reviewed,complete,ready,initialBranchId,bindings,
  choose:(id:string,branchId:string)=>setDraft(old=>({key:token,values:{...(old.key===token?old.values:{}),[id]:branchId},reviewed:false})),
  review:()=>{if(complete)setDraft(old=>({...old,key:token,reviewed:true}));},
  refresh:()=>setGeneration(g=>g+1)};
}
export function EmployeePortalReviewPanel({portal,disabled=false,onReviewAssignments,onReviewProfile}:{portal:ReturnType<typeof useEmployeePortalReview>;disabled?:boolean;onReviewAssignments?:(userId:string)=>void;onReviewProfile?:()=>void}){
 if(!portal.query)return null;
 if(portal.busy)return <LoadingState className="workspace-card" message="Loading eligible employee workplaces…"/>;
 if(portal.error)return <section className="workspace-card admin-form"><h2>Employee portal access</h2><Alert value={portal.error}/><button type="button" className="secondary-button" disabled={disabled} onClick={portal.refresh}>Refresh access review</button></section>;
 const data=portal.data;if(!data?.required)return null;
 const role=portal.query.mode.startsWith('role-'),select=(id:string,label:string,choices:{id:string;name:string}[],inactive=false)=><Field key={id} label={label} id={'employee-branch-'+id}><select id={'employee-branch-'+id} className="admin-select" value={portal.values[id]??''} disabled={disabled||inactive||!choices.length} onChange={e=>portal.choose(id,e.target.value)}><option value="">Select assigned workplace</option>{choices.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select></Field>;
 return <section className="workspace-card admin-form employee-portal-review" aria-label="Employee portal access review"><h2>{portal.reviewed?'Review portal grant':role?'Assign affected employees':'Employee portal access'}</h2>
 <p>Grant and profile creation commit together. No partial grant is saved.</p>
 {portal.initial?<>{select('initial','Assigned workplace',data.initialBranches)}{!data.initialBranches.length&&<p role="alert">Assign an authorized active workplace before granting access.</p>}<ReadField label="Existing profile" value="Not yet created"/></>:data.users.length?data.users.map(u=><article key={u.id} className="employee-portal-member"><strong>{u.name}</strong><ReadField label="Employee profile" value={u.profileState==='NEW'?'New profile':u.profileState==='ACTIVE'?'Existing active profile':'Inactive · no automatic activation'}/>{select(u.id,u.name+' workplace',u.branches,u.profileState==='INACTIVE')}{u.profileState==='INACTIVE'?<p role="alert">Profile activation required. An authorized administrator must activate this profile first.</p>:!u.branches.length?<p role="alert">No eligible workplace available. Review the assigned workplace and employee reassignment permissions before retrying.</p>:u.currentBranchId&&!u.branches.some(b=>b.id===u.currentBranchId)?<p>Current assignment is no longer eligible. Select a permitted workplace.</p>:null}{!u.branches.length&&onReviewAssignments&&<button type="button" className="secondary-button" disabled={disabled} onClick={()=>onReviewAssignments(u.id)}>Review assignments</button>}{(u.profileState==='INACTIVE'||(!u.branches.length&&u.currentBranchId!==null))&&onReviewProfile&&<button type="button" className="secondary-button" disabled={disabled} onClick={onReviewProfile}>Review employee profiles</button>}</article>):<p>No active assigned users are affected. Future assignments require eligible employee profiles.</p>}
 <button type="button" className="text-button" disabled={disabled} onClick={portal.refresh}>Refresh eligible workplaces</button>
 {portal.reviewed?<p role="status">All affected employee assignments are reviewed. Confirm the access change to save.</p>:<button type="button" className="secondary-button" disabled={disabled||!portal.complete} onClick={portal.review}>{role?'Review grant':'Review access'}</button>}
 </section>;
}
