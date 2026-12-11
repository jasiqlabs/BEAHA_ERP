import {useActiveReadRefresh} from '../../shared/use-active-read-refresh.ts';
import {useViewPreference} from '../../shared/view-preferences.tsx';
import {DirectorySummaryCards} from '../../shared/DirectorySummary.tsx';
import {DirectoryControls} from '../../shared/DirectoryControls.tsx';
import type {DirectorySort,DirectoryLimit} from '../../shared/DirectoryControls.tsx';
import {LocationDirectoryFilter} from './LocationDirectoryFilter.tsx';
import {DirectoryTable,StatusBadge} from '../../shared/DirectoryTable.tsx';
import {LoadingLabel,LoadingState} from '../../shared/Loading.tsx';
import {useCallback,useEffect,useRef,useState} from 'react';
import type {FormEvent} from 'react';
import type {AuthMe,DirectorySummary,UserSummary,UserDetail,UserCreate,UserEdit,UserStatus,RoleOption} from '@beaha/contracts';
import {RecordActions,DetailActions} from './RecordActions.tsx';
import {userActions,viewAction} from './record-actions.ts';
import {identityApi,permissions as P} from './admin-api.ts';
import {useEmployeePortalReview,EmployeePortalReviewPanel} from './EmployeePortalReview.tsx';
import {LocationAssignments} from '../locations/LocationAssignments.tsx';
import {Alert,Busy,DetailLoading,DeferredSection,Field,Footer,History,Pager,ReadField,Title,UnknownActions,notice,useLogicalMutation,useUnsavedDraft} from './AdminShared.tsx';
import type {Notice} from './AdminShared.tsx';
import {accessUnavailable,rebaseField,eligibleRoleChoices,replacementRole} from './form-review.ts';

const base='/administration/users';
type Props={me:AuthMe;path:string;onNavigate:(p:string)=>void;onUnauthorized:()=>void};
function may(me:AuthMe,...keys:string[]){return keys.every(k=>me.deliveredActions.includes(k));}
type Filters={search:string;roleId:string;active:string;branchId:string;warehouseId:string;protected:string;createdFrom:string;createdTo:string};
const emptyFilters:Filters={search:'',roleId:'',active:'',branchId:'',warehouseId:'',protected:'',createdFrom:'',createdTo:''};
function Directory({me,onNavigate,onUnauthorized}:Props){
 const [filters,setFilters]=useViewPreference('users:draft',()=>({...emptyFilters})),[applied,setApplied]=useViewPreference('users:applied',()=>({...emptyFilters}));
 const [items,setItems]=useState<UserSummary[]>([]),[roleOptions,setRoleOptions]=useState<RoleOption[]>([]),[next,setNext]=useState<string|null>(null),[stack,setStack]=useState<(string|null)[]>([null]);
 const [pending,setPending]=useState(true),[error,setError]=useState<Notice|null>(null),[loaded,setLoaded]=useState(false),[accessError,setAccessError]=useState<Notice|null>(null);
 const [summary,setSummary]=useState<DirectorySummary|null>(null),[locationFiltersAvailable,setLocationFiltersAvailable]=useState(false);
 const [sort,setSort]=useViewPreference<DirectorySort>('users:order',()=> 'asc'),[limit,setLimit]=useViewPreference<DirectoryLimit>('users:limit',()=>25);
 const sequence=useRef(0),canCreate=may(me,P.userCreate,P.userAssign);
 const load=useCallback(async(f:Filters,cursor:string|null)=>{
  const id=++sequence.current;setPending(true);setError(null);setLoaded(false);setItems([]);setNext(null);setSummary(null);
  try{const page=await identityApi.users({...f,cursor,limit,sort,includeSummary:true});if(id!==sequence.current)return;setItems(page.items);setNext(page.nextCursor);setSummary(page.summary??null);setLocationFiltersAvailable(page.locationFiltersAvailable===true);setLoaded(true);setAccessError(null);setRoleOptions(old=>{const all=new Map(old.map(x=>[x.id,x]));for(const item of page.items)all.set(item.role.id,item.role);return [...all.values()];});}
  catch(e){if(id!==sequence.current)return;const n=notice(e);setError(n);if(n.status===401||n.status===403||n.status===404){setRoleOptions([]);setLocationFiltersAvailable(false);setAccessError(n);}if(n.status===401)onUnauthorized();}finally{if(id===sequence.current)setPending(false);}
 },[onUnauthorized,sort,limit,me.policyVersion]);
 useEffect(()=>{void load(applied,stack[stack.length-1]);return()=>{sequence.current++;};},[applied,stack,load]);
 useActiveReadRefresh(!pending,()=>{void load(applied,stack[stack.length-1]);});
 function apply(e?:FormEvent){e?.preventDefault();setSummary(null);setApplied({...filters});setStack([null]);}
 function clear(){setSummary(null);setFilters(emptyFilters);setApplied({...emptyFilters});setStack([null]);}
 if(accessError)return <main className="workspace-content enterprise-admin"><Title title="Users"/><Alert value={error??accessError}/><button className="secondary-button" disabled={pending} onClick={()=>setStack([null])}>Refresh list</button><button className="secondary-button" onClick={clear}>Clear search and filters</button></main>;
 return <><main className="workspace-content enterprise-admin"><Title title="Users" subtitle={canCreate?'Manage authorized accounts':'Read-only directory'} action={canCreate&&<button className="primary-button" onClick={()=>onNavigate(base+'/new')}>+ Create user</button>}/>
 <DirectorySummaryCards summary={summary} busy={pending} noun="users" status={applied.active==='true'?'active':applied.active==='false'?'inactive':'all'} onStatus={status=>{const active=status==='all'?'':status==='active'?'true':'false';setSummary(null);setFilters(f=>({...f,active}));setApplied(f=>({...f,active}));setStack([null]);}}/>
 <form className="enterprise-filter-panel" onSubmit={apply}>
 <div className="enterprise-filter-heading"><strong>Filter users &amp; access</strong><DirectoryControls sort={sort} limit={limit} busy={pending} onSort={value=>{setSummary(null);setSort(value);setStack([null]);}} onLimit={value=>{setSummary(null);setLimit(value);setStack([null]);}}/></div>
 <div className="enterprise-filter-grid"><Field label="User search" id="user-search"><input id="user-search" className="admin-input" placeholder="Name / mobile" value={filters.search} maxLength={120} onChange={e=>setFilters(f=>({...f,search:e.target.value}))}/></Field>
 {may(me,P.roleView)?<LocationDirectoryFilter type="ROLE" value={filters.roleId} onChange={roleId=>setFilters(f=>({...f,roleId}))} onUnauthorized={onUnauthorized}/>:<Field label="Role" id="filter-role"><select className="admin-select" id="filter-role" value={filters.roleId} onChange={e=>setFilters(f=>({...f,roleId:e.target.value}))}><option value="">All observed roles</option>{filters.roleId&&!roleOptions.some(r=>r.id===filters.roleId)&&<option value={filters.roleId}>Previously selected role</option>}{roleOptions.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select></Field>}
 <Field label="Status" id="filter-status"><select className="admin-select" id="filter-status" value={filters.active} onChange={e=>setFilters(f=>({...f,active:e.target.value}))}><option value="">All statuses</option><option value="true">Active</option><option value="false">Inactive</option></select></Field>
 {locationFiltersAvailable&&may(me,'locations.view')&&<><LocationDirectoryFilter type="BRANCH" value={filters.branchId??''} onChange={branchId=>setFilters(f=>({...f,branchId}))} onUnauthorized={onUnauthorized}/><LocationDirectoryFilter type="WAREHOUSE" value={filters.warehouseId??''} onChange={warehouseId=>setFilters(f=>({...f,warehouseId}))} onUnauthorized={onUnauthorized}/></>}
 <Field label="Account type" id="filter-account"><select className="admin-select" id="filter-account" value={filters.protected??''} onChange={e=>setFilters(f=>({...f,protected:e.target.value}))}><option value="">All types</option><option value="false">Ordinary</option><option value="true">Protected</option></select></Field>
 </div><details className="enterprise-date-filter" open={!!(filters.createdFrom||filters.createdTo)||undefined}><summary>Created date range (IST)</summary><div className="enterprise-filter-grid"><Field label="From date" id="user-created-from"><input type="date" id="user-created-from" className="admin-input" value={filters.createdFrom??''} max={filters.createdTo||undefined} onChange={e=>setFilters(f=>({...f,createdFrom:e.target.value}))}/></Field><Field label="To date" id="user-created-to"><input type="date" id="user-created-to" className="admin-input" value={filters.createdTo??''} min={filters.createdFrom||undefined} onChange={e=>setFilters(f=>({...f,createdTo:e.target.value}))}/></Field></div></details><div className="enterprise-filter-footer"><small>{locationFiltersAvailable?'Branch and warehouse filters match explicit assignments. Working location is unchanged.':!may(me,P.roleView)?'Role choices are limited to authorized user results.':'Search and status apply to the authorized directory.'}{Object.values(applied).some(Boolean)?' · Filters applied':''}</small><div><button type="button" className="secondary-button" onClick={clear}>Reset</button><button type="submit" className="primary-button">Apply filters</button></div></div>
 </form>
 {pending?<Busy/>:error?<><Alert value={error}/><button className="secondary-button" onClick={()=>setStack([null])}>Refresh list</button></>:loaded&&items.length===0?<section className="workspace-card admin-empty"><h2>{Object.values(applied).some(Boolean)?'No matching users':'No users available'}</h2><p>{Object.values(applied).some(Boolean)?'Try a different search or clear filters.':'Authorized accounts will appear here.'}</p>{stack.length>1&&<button className="secondary-button" onClick={()=>setStack(s=>s.slice(0,-1))}>Previous page</button>}</section>:<DirectoryTable label="User directory" rows={items} columns={[
 {key:'name',label:'Name',primary:true,render:u=><button type="button" className="enterprise-record-name" onClick={()=>onNavigate(base+'/'+u.id)}><span className="enterprise-avatar" aria-hidden="true">{u.name.trim().split(/\s+/).slice(0,2).map(n=>n[0]).join('').toUpperCase()}</span><span>{u.name}</span></button>},
 {key:'mobile',label:'Mobile number',render:u=>u.mobileDisplay},
 {key:'role',label:'Role',render:u=>u.role.name},
 ...(items.some(u=>u.locationSummary!==undefined)?[{key:'scope',label:'Branch / warehouse',render:(u:UserSummary)=>{const v=u.locationSummary;return !v?'Not available':v.allLocations?<span className="enterprise-account-type protected">All locations</span>:<><span>{v.firstBranch??'No branch'}{v.branches>1?' +'+(v.branches-1):''}</span><small className="directory-secondary">{v.firstWarehouse??'No warehouse'}{v.warehouses>1?' +'+(v.warehouses-1):''}</small></>;}}]:[]),
 {key:'type',label:'Account type',render:u=><span className={'enterprise-account-type'+(u.protected?' protected':'')}>{u.protected?'Protected':'Ordinary'}</span>},
 {key:'status',label:'Status',render:u=><StatusBadge active={u.active}/>},
 ...(items.some(u=>u.createdAt!==undefined)?[{key:'created',label:'Created on',render:(u:UserSummary)=>u.createdAt&&Number.isFinite(new Date(u.createdAt).getTime())?new Intl.DateTimeFormat('en-IN',{day:'2-digit',month:'short',year:'numeric',timeZone:'Asia/Kolkata'}).format(new Date(u.createdAt)):'Not available'}]:[]),
 {key:'actions',label:'Actions',render:u=><RecordActions name={u.name} scopeKey={me.user.id+'|'+me.policyVersion} onNavigate={onNavigate} onUnauthorized={onUnauthorized} actions={[viewAction(base+'/'+u.id),...userActions(me,u)]}/>}
 ]}><Pager count={items.length} total={summary?.total} pageNumber={stack.length} previous={stack.length>1} next={!!next} busy={pending} onPrevious={()=>setStack(s=>s.slice(0,-1))} onNext={()=>next&&setStack(s=>[...s,next])}/></DirectoryTable>}
 </main></>;
}
function useUser(id:string|undefined,onUnauthorized:()=>void){
 const [user,setUser]=useState<UserDetail|null>(null),[pending,setPending]=useState(!!id),[error,setError]=useState<Notice|null>(null);
 const seq=useRef(0);
 const load=useCallback(async()=>{
  if(!id)return;const n=++seq.current;setPending(true);setError(null);
  try{const v=await identityApi.user(id);if(n===seq.current)setUser(v);return v;}catch(e){if(n===seq.current){const x=notice(e);setError(x);setUser(null);if(x.status===401)onUnauthorized();}}finally{if(n===seq.current)setPending(false);}
 },[id,onUnauthorized]);
 useEffect(()=>{setUser(null);void load();return()=>{seq.current++;};},[load]);
 return {user,pending,error,load};
}
function UserDetails({id,me,onNavigate,onUnauthorized}:Props&{id:string}){
 const {user,pending,error,load}=useUser(id,onUnauthorized);
 const history=useCallback((cursor:string|null)=>identityApi.userHistory(id,cursor),[id]);
 if(pending)return <DetailLoading title="User details" onBack={()=>onNavigate(base)}/>;
 if(!user)return <main className="workspace-content enterprise-admin"><Title title="User details" back={()=>onNavigate(base)}/><Alert value={error}/><button className="secondary-button" onClick={()=>void load()}>Refresh</button></main>;
 const canAssignLocations=user.allowedActions.includes('locations.assign_scope')&&may(me,'identity.users.view','locations.assign_scope')&&me.user.id!==id;
 const actions=userActions(me,user);
 return <><main className="workspace-content enterprise-admin"><Title title={user.name} subtitle={user.role.name+' · '+(user.active?'Active':'Inactive')+(user.protected?' · Protected':'')} back={()=>onNavigate(base)} action={<DetailActions name={user.name} actions={actions} scopeKey={me.user.id+'|'+me.policyVersion} onNavigate={onNavigate} onUnauthorized={onUnauthorized}/>}/>
 <div className="enterprise-detail-grid"><section className="workspace-card admin-form enterprise-detail-section"><h2>Account information</h2><ReadField label="Name" value={user.name}/><ReadField label="Mobile number" value={user.mobileDisplay}/><ReadField label="Role" value={user.role.name}/><ReadField label="Status" value={<StatusBadge active={user.active}/>}/><ReadField label="Account type" value={user.protected?'Protected administrator':'Ordinary account'}/><ReadField label="Created on" value={new Date(user.createdAt).toLocaleDateString('en-IN',{timeZone:'Asia/Kolkata',day:'2-digit',month:'short',year:'numeric'})}/>{!user.roleActive&&<p className="workspace-note">The assigned role is inactive. Sign-in is unavailable.{!user.active&&' Select an active role before activating this user.'}</p>}</section>

 {canAssignLocations&&<section className="workspace-card enterprise-access-card"><h2>Branch &amp; warehouse access</h2><p>Manage the explicit locations this user can work in.</p><div className="enterprise-access-context"><strong>{user.role.name}</strong><small>Assigned role · location access is managed separately</small></div><button className="secondary-button" onClick={()=>onNavigate(base+'/'+id+'/locations')}>Manage location access <span aria-hidden="true">→</span></button></section>}</div>
 {user.protected&&<p className="workspace-note">Protected administrator cannot be deactivated or reassigned.</p>}
 {user.allowedActions.includes(P.userHistory)&&<DeferredSection title="Activity &amp; audit history" description="View recorded account changes and their authors."><History load={history} onUnauthorized={onUnauthorized}/></DeferredSection>}
 </main></>;
}
function RolePicker({value,onChange,disabled,allowUnchanged=false}:{value:string;onChange:(v:string,option?:RoleOption)=>void;disabled:boolean;allowUnchanged?:boolean}){
 const [items,setItems]=useState<RoleOption[]>([]),[search,setSearch]=useState(''),[applied,setApplied]=useState(''),[next,setNext]=useState<string|null>(null),[pending,setPending]=useState(true),[error,setError]=useState<Notice|null>(null);
 const seq=useRef(0);
 const [selected,setSelected]=useState<RoleOption|undefined>(undefined);
 const load=useCallback(async(cursor:string|null,append=false)=>{
  const token=++seq.current;setPending(true);setError(null);
  try{const page=await identityApi.options({search:applied,cursor,limit:25});if(token!==seq.current)return;setItems(prev=>append?[...prev,...page.items]:page.items);setNext(page.nextCursor);}catch(e){if(token===seq.current){setItems([]);setNext(null);setSelected(undefined);onChange('');setError(notice(e));}}finally{if(token===seq.current)setPending(false);}
 },[applied,onChange]);
 useEffect(()=>{void load(null);return()=>{seq.current++;};},[load]);
 const options=eligibleRoleChoices(items,selected,value);
 return <div className="admin-field"><label htmlFor="roleId">Role</label><div className="admin-search"><input className="admin-input" aria-label="Search eligible roles" placeholder="Search eligible roles" value={search} disabled={disabled} onChange={e=>setSearch(e.target.value)} maxLength={120}/><button className="secondary-button" type="button" disabled={disabled||pending} onClick={()=>{if(applied===search)void load(null);else setApplied(search);}}>Find</button></div>
 <select className="admin-select" id="roleId" value={value} disabled={disabled||pending||!!error} onChange={e=>{const choice=options.find(x=>x.id===e.target.value);setSelected(choice);onChange(e.target.value,choice);}}><option value="">{allowUnchanged?'Keep current role':'Select active eligible role'}</option>{options.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select>
 {pending&&<LoadingState message="Loading eligible roles…"/>}<Alert value={error}/>{next&&<button className="text-button" type="button" disabled={disabled||pending} onClick={()=>void load(next,true)}>More eligible roles</button>}
 {!pending&&!error&&!items.length&&<p>No eligible roles match your search.</p>}</div>;
}
type FormPayload=Omit<UserCreate,'requestKey'>|Omit<UserEdit,'requestKey'>;
function UserEditor({me,id,onNavigate,onUnauthorized}:Props&{id?:string}){
 const editing=!!id,{user,pending,error,load}=useUser(id,onUnauthorized);
 const [name,setName]=useState(''),[mobile,setMobile]=useState(''),[roleId,setRoleId]=useState(''),[active,setActive]=useState(true),[baseUser,setBaseUser]=useState<UserDetail|null>(null);
 const [localError,setLocalError]=useState<Notice|null>(null),[review,setReview]=useState(false),[portalRole,setPortalRole]=useState(false);
 const changeRole=useCallback((value:string,option?:RoleOption)=>{setRoleId(value);setPortalRole(option?.employeePortal===true);},[]);
 const portal=useEmployeePortalReview(active&&roleId&&portalRole&&(!editing||roleId!==baseUser?.role.id)?(editing?{mode:'user-role',userId:id!,roleId}:{mode:'user-create',roleId}):null,onUnauthorized);
 const canAssign=may(me,P.userAssign)&&(!editing||!!baseUser?.allowedActions.includes(P.userAssign));
 useEffect(()=>{if(user&&!baseUser){setBaseUser(user);setName(user.name);setMobile(user.mobileDisplay);setRoleId('');setActive(user.active);}},[user,baseUser]);
 const permitted=editing?!!baseUser?.allowedActions.includes(P.userEdit)&&may(me,P.userEdit):may(me,P.userCreate,P.userAssign);
 const clearDraft=useUnsavedDraft(!!permitted&&(editing?!!baseUser&&(name.trim()!==baseUser.name||!!replacementRole(roleId,baseUser.role.id)):!!name.trim()||!!mobile.trim()||!!roleId||!active));
 const mutation=useLogicalMutation<FormPayload>(editing?P.userEdit:P.userCreate,async payload=>{
  const saved=editing?await identityApi.editUser(id!,payload as UserEdit,me.csrfToken):await identityApi.createUser(payload as UserCreate,me.csrfToken);
  return {resultRef:saved.id};
 },ref=>{clearDraft();onNavigate(base+'/'+ref);},onUnauthorized,me.user.id,editing?base+'/'+id+'/edit':base+'/new');
 function submit(e:FormEvent){
  e.preventDefault();if(!permitted||mutation.locked||pending||mutation.error?.code==='STALE_RECORD'||!portal.ready)return;setLocalError(null);mutation.clearError();
  if(!name.trim()){setLocalError({field:'name',message:'Enter a name.'});document.getElementById('name')?.focus();return;}
  if(!editing){const compact=mobile.replace(/[ ()-]/g,'').replace(/^\+91/,'');if(!/^[6-9][0-9]{9}$/.test(compact)){setLocalError({field:'mobile',message:'Enter a valid 10-digit mobile number.'});document.getElementById('mobile')?.focus();return;}
   if(!roleId){setLocalError({field:'roleId',message:'Select an eligible active role.'});document.getElementById('roleId')?.focus();return;}
   mutation.submit({name:name.trim(),mobile:'+91'+compact,roleId,active,...(portal.data?.required&&portal.initialBranchId?{employeePortalInitialBranchId:portal.initialBranchId}:{})});
  }else if(baseUser){
   const changed:Omit<UserEdit,'requestKey'>={expectedVersion:baseUser.version};if(name.trim()!==baseUser.name)changed.name=name.trim();const replacement=canAssign?replacementRole(roleId,baseUser.role.id):undefined;if(replacement){changed.roleId=replacement;if(portal.data?.required)changed.employeePortalBindings=portal.bindings;}
   if(!changed.name&&!changed.roleId){setLocalError({message:'No changes to save.'});return;}mutation.submit(changed);
  }
 }
 async function refreshRecord(){const v=await load();if(v&&baseUser){setName(old=>rebaseField(baseUser.name,old,v.name));setRoleId(old=>replacementRole(old,v.role.id)??'');portal.refresh();setBaseUser(v);setActive(v.active);setReview(true);mutation.clearError();}else setBaseUser(null);}
 if(editing&&pending&&!baseUser)return <main className="workspace-content enterprise-admin"><Busy/></main>;
 if((editing&&!baseUser)||!permitted||accessUnavailable(mutation.error))return <main className="workspace-content enterprise-admin"><Title title="User details" back={()=>onNavigate(base)}/><Alert value={mutation.error??error??{message:'You do not have permission to perform this action.'}}/></main>;
 const msg=localError??mutation.error;
 return <><main className="workspace-content enterprise-admin enterprise-form-page"><Title title={editing?'Edit user':'Create user'} subtitle={editing?'Update permitted fields.':'Create an ordinary account.'} back={()=>onNavigate(editing?base+'/'+id:base)}/>
 <form id="user-form" className="workspace-card admin-form enterprise-editor enterprise-form-surface" onSubmit={submit} noValidate><fieldset disabled={mutation.locked}><legend>Account information</legend>
 <Field label="Name (required)" id="name" error={msg}><input className="admin-input" id="name" value={name} maxLength={120} aria-invalid={msg?.field==='name'} onChange={e=>{setName(e.target.value);setLocalError(old=>old?.field==='name'?null:old);}}/></Field>
 {editing?<ReadField label="Mobile number" value={baseUser!.mobileDisplay}/>:<Field label="Mobile number (required)" id="mobile" error={msg}><input className="admin-input" id="mobile" type="tel" autoComplete="off" placeholder="+91 Enter mobile number" maxLength={40} aria-invalid={msg?.field==='mobile'} value={mobile} onChange={e=>{setMobile(e.target.value);setLocalError(old=>old?.field==='mobile'?null:old);}}/></Field>}
 {editing&&<ReadField label="Current role" value={baseUser!.role.name}/>}{(!editing||canAssign)&&<RolePicker value={roleId} onChange={changeRole} disabled={mutation.locked} allowUnchanged={editing}/>}
 {msg?.field==='roleId'&&<p role="alert" className="field-error">{msg.message}</p>}
 {!editing&&<label className="admin-check"><input type="checkbox" checked={active} onChange={e=>setActive(e.target.checked)}/>Active account</label>}
 </fieldset></form>
 <EmployeePortalReviewPanel portal={portal} onReviewAssignments={me.deliveredActions.includes('identity.users.view')&&me.deliveredActions.includes('locations.assign_scope')?u=>onNavigate('/administration/users/'+u+'/locations'):undefined} onReviewProfile={me.deliveredActions.includes('employees.view')?()=>onNavigate('/employees'):undefined} disabled={mutation.locked||mutation.error?.code==='STALE_RECORD'}/>
 {editing&&<p className="workspace-note">Change mobile separately after identity verification.</p>}{!editing&&<p className="workspace-note">Only authorized roles can be assigned. After saving, review location access in the account details if permitted. The user signs in with their registered mobile number.</p>}
 {msg&&!['name','mobile','roleId'].includes(msg.field??'')&&<Alert value={msg}/>}
 {mutation.error?.code==='STALE_RECORD'&&<button className="secondary-button" disabled={pending} onClick={()=>void refreshRecord()}>Refresh and review latest details</button>}
 {review&&baseUser&&<section className="workspace-card"><h2>Latest saved details</h2><p>{baseUser.name} · {baseUser.role.name}</p><p>Your draft has been retained. Review it before saving.</p></section>}
 <UnknownActions mutation={mutation}/>
 </main><Footer><button className="primary-button" type="submit" form="user-form" disabled={mutation.locked||pending||mutation.error?.code==='STALE_RECORD'||!portal.ready}><LoadingLabel active={mutation.state==='pending'}>{mutation.state==='pending'?'Saving…':portal.data?.required?'Confirm grant and save':editing?'Save changes':'Save user'}</LoadingLabel></button><button className="secondary-button" disabled={mutation.locked} onClick={()=>onNavigate(editing?base+'/'+id:base)}>Cancel</button></Footer></>;
}
function Lifecycle({me,id,onNavigate,onUnauthorized,mobileChange}:Props&{id:string;mobileChange:boolean}){
 const {user,pending,error,load}=useUser(id,onUnauthorized);
 const [mobile,setMobile]=useState(''),[confirmed,setConfirmed]=useState(false),[localError,setLocalError]=useState<Notice|null>(null);
 const portal=useEmployeePortalReview(!mobileChange&&user&&!user.active&&user.roleActive&&user.employeePortal?{mode:'user-activate',userId:id}:null,onUnauthorized);
 const clearDraft=useUnsavedDraft(!!mobile.trim()||confirmed);
 const mutation=useLogicalMutation<Omit<UserEdit,'requestKey'>|Omit<UserStatus,'requestKey'>>(mobileChange?P.userEdit:P.userStatus,async payload=>{
  const saved=mobileChange?await identityApi.editUser(id,payload as UserEdit,me.csrfToken):await identityApi.userStatus(id,payload as UserStatus,me.csrfToken);return {resultRef:saved.id};
 },ref=>{clearDraft();onNavigate(base+'/'+ref);},onUnauthorized,me.user.id,base+'/'+id+(mobileChange?'/mobile':'/status'));
 if(pending)return <main className="workspace-content enterprise-admin"><Busy/></main>;
 const allowed=user&&(mobileChange?may(me,P.userEdit)&&user.allowedActions.includes(P.userEdit)&&(me.user.id!==id||user.protected):may(me,P.userStatus)&&user.allowedActions.includes(P.userStatus)&&!user.protected);
 if(!user||!allowed||accessUnavailable(mutation.error))return <main className="workspace-content enterprise-admin"><Title title="Action unavailable" back={()=>onNavigate(base+'/'+id)}/><Alert value={mutation.error??error??{message:user?.protected&&!mobileChange?'This administrator is protected. Its required access cannot be removed.':'You do not have permission to perform this action.'}}/></main>;
 if(!mobileChange&&!user.active&&!user.roleActive)return <main className="workspace-content enterprise-admin"><Title title="Action unavailable" back={()=>onNavigate(base+'/'+id)}/><Alert value={{message:'Select an active role before activating this user.'}}/></main>;
 const title=mobileChange?'Change mobile number':user.active?'Deactivate user':'Activate user';
 function submit(e:FormEvent){e.preventDefault();if(!user||!confirmed||mutation.locked||mutation.error?.code==='STALE_RECORD'||!portal.ready)return;setLocalError(null);
  if(mobileChange){const compact=mobile.replace(/[ ()-]/g,'').replace(/^\+91/,'');if(!/^[6-9][0-9]{9}$/.test(compact)){setLocalError({field:'mobile',message:'Enter a valid 10-digit mobile number.'});document.getElementById('mobile')?.focus();return;}mutation.submit({mobile:'+91'+compact,identityChecked:true,expectedVersion:user.version});}
  else mutation.submit({active:!user.active,expectedVersion:user.version,...(portal.data?.required?{employeePortalBindings:portal.bindings}:{})});
 }
 return <><main className="workspace-content enterprise-admin"><Title title={title} subtitle={user.name} back={()=>onNavigate(base+'/'+id)}/><form id="lifecycle-form" className="workspace-card admin-form" onSubmit={submit}><fieldset disabled={mutation.locked}><ReadField label="Current mobile number" value={user.mobileDisplay}/><ReadField label="Account status" value={user.active?'Active':'Inactive'}/>{mobileChange?<Field id="mobile" label="New mobile number" error={localError??mutation.error}><input className="admin-input" id="mobile" type="tel" value={mobile} maxLength={40} aria-invalid={(localError??mutation.error)?.field==='mobile'} onChange={e=>{setMobile(e.target.value);setConfirmed(false);if(localError?.field==='mobile')setLocalError(null);}}/></Field>:null}<p>{mobileChange?'Changing the registered mobile number revokes existing sessions. The user must sign in again with the new number. Verify the user’s identity before continuing.':user.active?'Deactivation prevents sign-in and revokes existing sessions.':'Activation permits a new sign-in only if the assigned role is active. Old sessions remain revoked.'}</p><label className="admin-check"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/>{mobileChange?'I have verified the user’s identity.':'I confirm this account status change.'}</label></fieldset></form><EmployeePortalReviewPanel portal={portal} onReviewAssignments={me.deliveredActions.includes('identity.users.view')&&me.deliveredActions.includes('locations.assign_scope')?u=>onNavigate('/administration/users/'+u+'/locations'):undefined} onReviewProfile={me.deliveredActions.includes('employees.view')?()=>onNavigate('/employees'):undefined} disabled={mutation.locked||mutation.error?.code==='STALE_RECORD'}/>{(localError??mutation.error)?.field!=='mobile'&&<Alert value={localError??mutation.error}/>} {mutation.error?.code==='STALE_RECORD'&&<button className="secondary-button" onClick={()=>{setConfirmed(false);portal.refresh();void load();mutation.clearError();}}>Refresh latest details</button>}<UnknownActions mutation={mutation}/></main><Footer><button className="primary-button" type="submit" form="lifecycle-form" disabled={!confirmed||mutation.locked||mutation.error?.code==='STALE_RECORD'||!portal.ready}><LoadingLabel active={mutation.state==='pending'}>{mutation.state==='pending'?'Saving…':title}</LoadingLabel></button><button className="secondary-button" disabled={mutation.locked} onClick={()=>onNavigate(base+'/'+id)}>Cancel</button></Footer></>;
}
export function UserManagement(props:Props){
 if(!may(props.me,P.userView))return <main className="workspace-content enterprise-admin"><Title title="Users"/><Alert value={{message:'You do not have permission to view users.'}}/></main>;
 if(props.path===base)return <Directory {...props}/>;
 if(props.path===base+'/new')return <UserEditor {...props}/>;
 const rest=props.path.slice(base.length+1).split('/'),id=rest[0];
 if(!/^[0-9a-f-]{36}$/i.test(id))return <main className="workspace-content enterprise-admin"><Title title="Page unavailable" back={()=>props.onNavigate(base)}/></main>;
 if(rest.length===2&&rest[1]==='locations')return <LocationAssignments {...props} id={id}/>;
 if(rest.length===2&&rest[1]==='edit')return <UserEditor {...props} id={id}/>;
 if(rest.length===2&&(rest[1]==='mobile'||rest[1]==='status'))return <Lifecycle {...props} id={id} mobileChange={rest[1]==='mobile'}/>;
 if(rest.length===1)return <UserDetails key={props.me.user.id+"|"+props.me.policyVersion+"|"+id} {...props} id={id}/>;
 return <main className="workspace-content enterprise-admin"><Title title="Page unavailable" back={()=>props.onNavigate(base)}/></main>;
}
