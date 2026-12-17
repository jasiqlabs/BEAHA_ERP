import {useDebouncedSearch} from '../../shared/use-debounced-search.ts';
import {SearchableSelect} from '../../shared/SearchableSelect.tsx';
import {useViewPreference} from '../../shared/view-preferences.tsx';
import {useActiveReadRefresh} from '../../shared/use-active-read-refresh.ts';
import {DirectoryTable,DirectoryRecordName,RecordStatusBadge} from '../../shared/DirectoryTable.tsx';
import {SummaryCards} from '../../shared/DirectorySummary.tsx';
import type {SummaryMetric} from '../../shared/DirectorySummary.tsx';
import {FormPage,FormPanel} from '../../shared/FormLayout.tsx';
import {RecordActions} from '../identity/RecordActions.tsx';
import {WorkspaceIcon} from '../../shared/WorkspaceIcon.tsx';
import type {ReactNode} from 'react';
import {useEffect,useLayoutEffect,useState,useRef,useId} from 'react';
import type {AuthMe,LocationOption,LeadCreate,LeadEdit,LeadBranchOption,LeadDetail,LeadPage,LeadStatus,LeadProductOption,LeadHistoryPage,LeadAssignment,LeadFollowup,LeadStatusChange,LeadEmployeeOption,CustomerMinimal} from '@beaha/contracts';
import {Title,Field,ReadField,Alert,Busy,notice,useLogicalMutation,UnknownActions,useUnsavedDraft,Pager,confirmDraftDiscard} from '../identity/AdminShared.tsx';
import type {Notice} from '../identity/AdminShared.tsx';
import {customerApi,validMobile} from '../customers/customer-api.ts';
import {leadApi,leadStatusLabel,leadStatusChoices} from './lead-api.ts';
import type {LeadFilters} from './lead-api.ts';
import {loadLeadContactOptions} from './lead-contact-options.ts';
import type {LeadContactOption} from './lead-contact-options.ts';
import '../../shared/return-workspace.css';
import './leads.css';
type Props={me:AuthMe;path:string;workingLocation?:LocationOption;onNavigate:(path:string)=>void;onUnauthorized:()=>void};
const ROOT='/leads';
const validDay=(v:string)=>/^\d{4}-\d{2}-\d{2}$/.test(v)&&!v.startsWith('0000-')&&Number.isFinite(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
function currentBranch(p:Props){return p.workingLocation?.active&&p.workingLocation.type==='BRANCH'?p.workingLocation:undefined;}
const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
function canCreate(p:Props){return ['leads.view','leads.create','locations.context'].every(k=>p.me.deliveredActions.includes(k));}
export function LeadManagement(p:Props){
 if(!p.me.deliveredActions.includes('leads.view'))return <main className="workspace-content"><Title title="Leads" back={()=>p.onNavigate('/home')}/><Alert value={{message:'Inquiry access is unavailable with your current permissions.'}}/></main>;
 if(p.path===ROOT||p.path===ROOT+'/follow-ups')return <Directory p={p} queue={p.path!==ROOT}/>;
 if(p.path===ROOT+'/new')return <Create p={p}/>;
 const match=/^\/leads\/([0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})(\/(?:edit|assign|followup|status))?$/i.exec(p.path);
 if(!match)return <main className="workspace-content"><Title title="Leads" back={()=>p.onNavigate(ROOT)}/><Alert value={{message:'This inquiry is unavailable.'}}/></main>;
 const ref=match[1]!.toLowerCase(),mode=match[2]?.slice(1);return mode==='edit'?<Edit key={ref} p={p} refValue={ref}/>:<Detail key={ref} p={p} refValue={ref} initialMode={mode==='assign'||mode==='followup'||mode==='status'?mode:undefined}/>;

}
const dateLabel=(v:string)=>new Date(v+'T00:00:00Z').toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric',timeZone:'Asia/Kolkata'});
const timeLabel=(v:string)=>new Date(v).toLocaleString('en-IN',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Kolkata'});
const statusTone=(s:LeadStatus):'success'|'danger'|'warning'|'neutral'=>s==='CONVERTED'?'success':s==='LOST'?'danger':s==='NEW'?'neutral':'warning';
function LeadBadge({status,compact=false}:{status:LeadStatus;compact?:boolean}){
 const full=leadStatusLabel[status];
 if(compact&&status==='FOLLOW_UP_SCHEDULED')return <span className="lead-table-status" title={full}><span className="lead-visually-hidden">{full}</span><span aria-hidden="true"><RecordStatusBadge label="Follow-up" tone={statusTone(status)}/></span></span>;
 return <RecordStatusBadge label={full} tone={statusTone(status)}/>;
}
function Directory({p,queue}:{p:Props;queue:boolean}){
 const working=currentBranch(p),pref=queue?'lead-followups':'leads';
 const defaultFilters=():LeadFilters=>({branchIds:working?.id,includeSummary:'true',...(queue?{bucket:'scheduled',sort:'followup'}:{})});
 const [stored,setStored]=useViewPreference<LeadFilters>(pref+':filters',defaultFilters,v=>({...v,cursor:undefined})),[search,setSearch]=useViewPreference(pref+':search',()=>stored.search??''),[stack,setStack]=useState<(string|undefined)[]>([undefined]),[rev,setRev]=useState(0),[advanced,setAdvanced]=useState(false),[branchLabel,setBranchLabel]=useViewPreference<string|undefined>(pref+':branch-label',()=>stored.branchIds===working?.id?working?.name:undefined),[employeeLabel,setEmployeeLabel]=useViewPreference<string|undefined>(pref+':employee-label',()=>undefined),[filterError,setFilterError]=useState<Notice|null>(null);
 const filter:LeadFilters={...stored,includeSummary:'true',...(queue?{bucket:stored.bucket==='overdue'||stored.bucket==='today'||stored.bucket==='upcoming'?stored.bucket:'scheduled' as const,sort:'followup' as const}:{}),cursor:stack.at(-1)};
 const requestKey=JSON.stringify([p.me.user.id,p.me.policyVersion,filter,rev]);
 const [result,setResult]=useState<{key:string;page:LeadPage|null;error:Notice|null}>({key:'',page:null,error:null});
 useEffect(()=>{let live=true;void leadApi.list(filter,p.me.deliveredActions).then(page=>{if(live)setResult({key:requestKey,page,error:null});}).catch(e=>{if(live){const n=notice(e);setResult({key:requestKey,page:null,error:n});if(n.status===401)p.onUnauthorized();}});return()=>{live=false;};},[requestKey]);
 const current=result.key===requestKey?result:null,page=current?.page,totals=page?.summary,busy=!current;
 useActiveReadRefresh(!!page,()=>{setStack([undefined]);setRev(v=>v+1);});
 function apply(patch:Partial<LeadFilters>){setStored(v=>({...v,...patch,cursor:undefined}));setStack([undefined]);setFilterError(null);}
 useDebouncedSearch(search,stored.search??'',value=>apply({search:value||undefined}));
 function reset(){setSearch('');setBranchLabel(working?.name);setEmployeeLabel(undefined);setStored(defaultFilters());setStack([undefined]);setFilterError(null);}
 function dateFilter(key:'from'|'to'|'followupFrom'|'followupTo',value:string){const next={...stored,[key]:value||undefined};if(value&&!validDay(value)||next.from&&next.to&&next.from>next.to||next.followupFrom&&next.followupTo&&next.followupFrom>next.followupTo){setFilterError({message:'Choose an end date on or after the start date.'});return;}apply({[key]:value||undefined});}
 const card=(key:string,label:string,value:number|undefined,icon:SummaryMetric['icon'],tone:SummaryMetric['tone'],selected:boolean,onSelect:()=>void):SummaryMetric=>({key,label,value,icon,tone,selected,onSelect,disabled:!totals});
 const bucket=(key:LeadFilters['bucket'])=>apply({bucket:key,status:undefined});
 const cards:SummaryMetric[]=queue?[
 card('all','Scheduled follow-ups',totals?totals.overdue+totals.today+totals.upcoming:undefined,'calendar','primary',filter.bucket==='scheduled',()=>bucket('scheduled')),
 card('overdue','Overdue',totals?.overdue,'clock','danger',filter.bucket==='overdue',()=>bucket('overdue')),
 card('today','Today',totals?.today,'calendar','warning',filter.bucket==='today',()=>bucket('today')),
 card('upcoming','Upcoming',totals?.upcoming,'calendar','neutral',filter.bucket==='upcoming',()=>bucket('upcoming'))
 ]:[
 card('total','Total leads',totals?.total,'users','primary',!filter.bucket&&!filter.status,()=>bucket(undefined)),
 card('open','Open leads',totals?.open,'clock','warning',filter.bucket==='open',()=>bucket('open')),
 card('today',"Today's follow-ups",totals?.today,'calendar','primary',filter.bucket==='today',()=>bucket('today')),
 card('overdue','Overdue follow-ups',totals?.overdue,'clock','danger',filter.bucket==='overdue',()=>bucket('overdue')),
 card('converted','Converted',totals?.converted,'shield','success',filter.status==='CONVERTED',()=>apply({status:'CONVERTED',bucket:undefined})),
 card('lost','Lost',totals?.lost,'close','neutral',filter.status==='LOST',()=>apply({status:'LOST',bucket:undefined}))
 ];
 const onOptionError=(e:unknown)=>{if(notice(e).status===401)p.onUnauthorized();};
 const total=totals?(filter.bucket==='open'?totals.open:filter.bucket==='overdue'?totals.overdue:filter.bucket==='today'?totals.today:filter.bucket==='upcoming'?totals.upcoming:filter.bucket==='scheduled'?totals.overdue+totals.today+totals.upcoming:totals.total):undefined;
 return <main className="workspace-content enterprise-admin lead-workspace"><Title title={queue?'Follow-ups':'Lead management'} subtitle={queue?'Prioritize overdue, today and upcoming appointments':'Manage inquiries across authorized branches'} action={canCreate(p)?<button className="primary-button lead-primary" onClick={()=>p.onNavigate(ROOT+'/new')}><WorkspaceIcon name="personAdd"/> New lead</button>:undefined}/>
 <div className="lead-kpis"><SummaryCards cards={cards} busy={busy} label={queue?'Follow-up totals':'Lead totals'} caption={busy?'Loading totals…':!totals?'Totals unavailable. Refresh to try again.':'Counts follow branch, employee, search and date filters before the selected KPI. '+(queue?'Appointment times are IST.':'Open includes New, In Progress and Follow-up Scheduled.')}/></div>
 <section className="workspace-card lead-filter-panel"><div className="lead-filter-heading"><div><h2>{queue?'Scheduled appointments':'All leads'}</h2><p>{queue?'Appointments are ordered by scheduled time.':'Search and filter your lead directory.'}</p></div><div className="lead-actions"><button type="button" className="secondary-button" onClick={()=>setAdvanced(v=>!v)} aria-expanded={advanced}>Date filters</button><button type="button" className="secondary-button" onClick={reset}>Clear filters</button><button type="button" className="secondary-button" onClick={()=>{setStack([undefined]);setRev(v=>v+1);}}>Refresh</button></div></div>
 <div className="lead-filter-grid">
 <Field label="Search leads" id="lead-search"><div className="lead-search"><WorkspaceIcon name="search"/><input id="lead-search" type="search" className="admin-input" placeholder="Name or full mobile number" maxLength={120} value={search} onChange={e=>setSearch(e.target.value)}/></div></Field>
 {!queue&&<Field label="Status" id="lead-status"><select id="lead-status" className="admin-select" value={filter.status??''} onChange={e=>apply({status:(e.target.value||undefined) as LeadStatus|undefined,bucket:undefined})}><option value="">All statuses</option>{Object.entries(leadStatusLabel).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></Field>}
 <SearchableSelect<LeadBranchOption> id="lead-branch" label="Branch" value={filter.branchIds??''} selectedLabel={branchLabel} placeholder="All assigned branches" clearLabel="All assigned branches" load={async q=>({items:(await leadApi.branches(q)).items,nextCursor:null})} onChange={(id,row)=>{setBranchLabel(row?.name);setEmployeeLabel(undefined);apply({branchIds:id||undefined,employeeId:undefined});}} onError={onOptionError} errorMessage={e=>notice(e).message}/>
 <SearchableSelect<LeadEmployeeOption> key={filter.branchIds??'all'} id="lead-employee-filter" label="Assigned employee" value={filter.employeeId??''} selectedLabel={employeeLabel} placeholder="All employees" clearLabel="All employees" load={async q=>({items:(await leadApi.assignees(filter.branchIds,q)).items,nextCursor:null})} onChange={(id,row)=>{setEmployeeLabel(row?.name);apply({employeeId:id||undefined});}} onError={onOptionError} errorMessage={e=>notice(e).message}/>
 </div>
 {advanced&&<div className="lead-filter-grid lead-date-grid">{([{key:'from',label:'Inquiry from'},{key:'to',label:'Inquiry to'},{key:'followupFrom',label:'Follow-up from (IST)'},{key:'followupTo',label:'Follow-up to (IST)'}] as const).map(f=><Field key={f.key} label={f.label} id={'lead-'+f.key}><input type="date" id={'lead-'+f.key} className="admin-input" value={stored[f.key]??''} onChange={e=>dateFilter(f.key,e.target.value)}/></Field>)}</div>}
 <Alert value={filterError}/>{!queue&&<p className="lead-muted">Search by name prefix or complete mobile number. Follow-up dates filter active appointments only.</p>}</section>
 {busy?<Busy message="Loading leads…"/>:current?.error?<section className="workspace-card lead-filter-panel"><Alert value={current.error}/><button className="secondary-button" onClick={()=>{setStack([undefined]);setRev(v=>v+1);}}>Retry</button></section>:page&&<>{page.items.length?<DirectoryTable label={queue?'Follow-up queue':'Leads'} rows={page.items} columns={[
 {key:'name',label:'Lead',primary:true,render:l=><DirectoryRecordName name={l.name} detail={l.mobileDisplay} avatar onOpen={()=>p.onNavigate(ROOT+'/'+l.id)}/>},
 {key:'interest',label:'Product interest',render:l=><>{l.interestLabel}<small className="directory-secondary">{l.expectedTimeline}</small></>},
 {key:'status',label:'Status',render:l=><LeadBadge status={l.status} compact/>},
 {key:'location',label:'Branch / inquiry date',render:l=><>{l.branchName}<small className="directory-secondary">{dateLabel(l.inquiryDate)}</small></>},
 {key:'assignment',label:'Assigned employee',render:l=>l.assignedName??'Not assigned'},
 {key:'followup',label:'Next follow-up',render:l=>l.followupAt?<><span className={Date.parse(l.followupAt)<Date.now()?'lead-overdue':''}>{timeLabel(l.followupAt)}</span>{Date.parse(l.followupAt)<Date.now()&&<small className="directory-secondary lead-overdue">Overdue</small>}</>:<span className="lead-muted">Not scheduled</span>},
 {key:'actions',label:'Actions',render:l=><RecordActions name={l.name} scopeKey={p.me.user.id+'|'+p.me.policyVersion+'|'+(working?.id??'')} onNavigate={p.onNavigate} onUnauthorized={p.onUnauthorized} actions={[{label:'View details',path:ROOT+'/'+l.id},...(l.allowedActions.includes('leads.edit')?[{label:'Edit lead',path:ROOT+'/'+l.id+'/edit'}]:[]),...(l.allowedActions.includes('leads.assign')?[{label:'Assign employee',path:ROOT+'/'+l.id+'/assign'}]:[]),...(l.allowedActions.includes('leads.followup')?[{label:l.followupAt?'Reschedule follow-up':'Schedule follow-up',path:ROOT+'/'+l.id+'/followup'}]:[]),...(l.allowedActions.includes('leads.status')?[{label:'Update status',path:ROOT+'/'+l.id+'/status'}]:[])]}/>}
 ]}><Pager count={page.items.length} total={total} pageNumber={stack.length} previous={stack.length>1} next={!!page.nextCursor} busy={false} onPrevious={()=>setStack(s=>s.length>1?s.slice(0,-1):s)} onNext={()=>{if(page.nextCursor)setStack(s=>[...s,page.nextCursor!]);}}/></DirectoryTable>:<section className="workspace-card admin-empty"><h2>{queue?'No matching follow-ups':'No matching leads'}</h2><p>Try changing the filters or choose another authorized branch.</p><button className="secondary-button" onClick={reset}>Clear filters</button>{stack.length>1&&<button className="secondary-button" onClick={()=>setStack([undefined])}>First page</button>}</section>}</>}
 </main>;
}
function Create({p}:{p:Props}){
 const branch=currentBranch(p);
 if(!canCreate(p)||!branch)return <main className="workspace-content return-page"><Title title="New inquiry" back={()=>p.onNavigate(ROOT)}/><Alert value={{message:!canCreate(p)?'Inquiry creation permission is required.':'Choose an active assigned branch to create an inquiry.'}}/>{canCreate(p)&&<button className="primary-button" onClick={()=>p.onNavigate('/working-location')}>Choose branch</button>}</main>;
 return <InquiryForm key={branch.id} p={p} branch={branch}/>;
}
function Edit({p,refValue}:{p:Props;refValue:string}){
 const [row,setRow]=useState<LeadDetail|null>(null),[busy,setBusy]=useState(true),[err,setErr]=useState<Notice|null>(null),[rev,setRev]=useState(0);
 const allowed=p.me.deliveredActions.includes('leads.edit');
 useEffect(()=>{if(!allowed)return;let active=true;setBusy(true);setRow(null);setErr(null);void leadApi.detail(refValue,p.me.deliveredActions).then(v=>{if(active)setRow(v);}).catch(e=>{if(active){const n=notice(e);setErr(n);if(n.status===401)p.onUnauthorized();}}).finally(()=>{if(active)setBusy(false);});return()=>{active=false;};},[allowed,refValue,rev,p.me.policyVersion]);
 if(allowed&&row&&row.allowedActions.includes('leads.edit'))return <InquiryForm key={row.id+':'+row.version} p={p} branch={{id:row.branchId,name:row.branchName}} existing={row}/>;
 return <main className="workspace-content return-page"><Title title="Edit inquiry" back={()=>p.onNavigate(ROOT+'/'+refValue)}/>{allowed&&busy?<Busy message="Loading inquiry…"/>:<Alert value={err??{message:'This inquiry cannot be edited with your current access.'}}/>}{err&&<button className="secondary-button" onClick={()=>setRev(v=>v+1)}>Refresh</button>}</main>;
}
function InquiryForm({p,branch,existing}:{p:Props;branch:{id:string;name:string};existing?:LeadDetail}){
 const [name,setName]=useState(existing?.name??''),[mobile,setMobile]=useState(existing?.mobile??''),[alternate,setAlternate]=useState(existing?.alternateMobile??''),[date,setDate]=useState(existing?.inquiryDate??today()),[timeline,setTimeline]=useState(existing?.expectedTimeline??''),[notes,setNotes]=useState(existing?.notes??''),[manual,setManual]=useState(existing?.interestText??''),[interestMode,setInterestMode]=useState<'verified'|'manual'>(existing&&!existing.interestSkuId?'manual':'verified'),[product,setProduct]=useState<LeadProductOption|null>(existing?.interestSkuId?{id:existing.interestSkuId,label:existing.interestLabel}:null),[linked,setLinked]=useState<CustomerMinimal|null>(existing?.customerId?{id:existing.customerId,name:existing.name,mobileDisplay:existing.mobileDisplay}:null),[linkTouched,setLinkTouched]=useState(false),[lookupBusy,setLookupBusy]=useState(false),[chosenLead,setChosenLead]=useState<Extract<LeadContactOption,{kind:'lead'}>|null>(null),[error,setError]=useState<Notice|null>(null),[info,setInfo]=useState('');
 const sequence=useRef(0),contactSearch=useRef(''),nameInput=useRef<HTMLInputElement>(null);useLayoutEffect(()=>()=>{sequence.current++;},[branch.id,p.me.user.id,p.me.policyVersion]);
 type Draft=Omit<LeadCreate,'requestKey'>|Omit<LeadEdit,'requestKey'>;
 const action=existing?'leads.edit':'leads.create',backPath=existing?ROOT+'/'+existing.id:ROOT;
 const leadFingerprint=JSON.stringify([name,mobile,alternate,date,timeline,notes,interestMode,manual,product?.id,linked?.id]);const initialLead=useRef(leadFingerprint);
 const clearDraft=useUnsavedDraft(leadFingerprint!==initialLead.current);
 const mutation=useLogicalMutation<Draft>(action,body=>'expectedVersion'in body&&existing?leadApi.edit(existing.id,body,p.me.csrfToken):'branchId'in body?leadApi.create(body,p.me.csrfToken):Promise.reject(new Error('Review the inquiry details.')),ref=>{clearDraft();p.onNavigate(ROOT+'/'+ref);},p.onUnauthorized,p.me.user.id,existing?.id??branch.id,(key,action,body)=>'expectedVersion'in body&&existing?leadApi.recover(existing.id,key,action,body.expectedVersion):leadApi.operation(key,action));
 const busy=lookupBusy||mutation.locked;
 const formError=error??mutation.error;
 const fieldError=(field:string,id:string)=>formError?.field===field?{...formError,field:id}:null;
 function failure(e:unknown){const n=notice(e);setError(n);if(n.status===401)p.onUnauthorized();}
 function contactValid(){if(!name.trim()){setError({field:'name',message:'Enter the customer name.'});return false;}if(!validMobile(mobile)){setError({field:'mobile',message:'Enter a valid 10-digit Indian mobile number.'});return false;}if(alternate.trim()&&!validMobile(alternate)){setError({field:'alternateMobile',message:'Enter a valid alternate mobile number or leave it blank.'});return false;}return true;}
 const canLink=p.me.deliveredActions.includes('customers.lookup'),canViewCustomers=p.me.deliveredActions.includes('customers.view');
 function normalizedSearch(value:string){if(!validMobile(value.trim()))return undefined;const compact=value.trim().replace(/[ -]/g,'');return compact.startsWith('+91')?compact:'+91'+compact;}
 function confirmContactChange(){return !(name.trim()||mobile.trim()||alternate.trim()||linked)||window.confirm('Replace the current contact details? Your inquiry information will be kept.');}
 function resetFeedback(){setError(null);setInfo('');mutation.clearError();}
 async function searchContacts(search:string,cursor:string|null){
  return loadLeadContactOptions({search,exactMobile:canLink?normalizedSearch(search):undefined,cursor,
   ...(!existing?{readLeads:(search:string,cursor:string|null)=>leadApi.list({branchIds:branch.id,search,cursor:cursor??undefined},p.me.deliveredActions)}:{}),
   ...(canViewCustomers?{readCustomers:(search:string,cursor:string|null)=>customerApi.list(branch.id,search,cursor)}:{}),
   ...(canLink?{lookupCustomer:(mobile:string)=>customerApi.lookup(branch.id,mobile)}:{})});
 }
 async function selectContact(option?:LeadContactOption){
  if(busy||!option)return;
  if(option.kind==='lead'){
   if(existing)return;
   setChosenLead(option);resetFeedback();return;
  }
  if((!canLink&&!canViewCustomers)||!confirmContactChange())return;
  if(option.mobile){
   setChosenLead(null);setLinked(canLink?option.customer:null);setLinkTouched(canLink);setName(option.name);setMobile(option.mobile);setAlternate('');resetFeedback();return;
  }
  if(!canViewCustomers)return;
  const s=++sequence.current;setLookupBusy(true);resetFeedback();
  try{
   const detail=await customerApi.detail(option.customer.id,branch.id);
   if(s!==sequence.current)return;
   setChosenLead(null);setLinked(canLink?option.customer:null);setLinkTouched(canLink);setName(detail.name);setMobile(detail.mobile??'');setAlternate('');resetFeedback();
  }catch(e){if(s===sequence.current)failure(e);}finally{if(s===sequence.current)setLookupBusy(false);}
 }
 function manualContact(){
  if(busy)return;
  if(existing){if(!canLink||!linked)return;if(!window.confirm('Remove the customer link? The contact details will be kept.'))return;setLinked(null);setLinkTouched(true);resetFeedback();nameInput.current?.focus();return;}
  if(!confirmContactChange())return;
  const typed=normalizedSearch(contactSearch.current);
  setChosenLead(null);setLinked(null);setLinkTouched(true);setName('');setMobile(typed??'');setAlternate('');resetFeedback();contactSearch.current='';requestAnimationFrame(()=>nameInput.current?.focus());
 }
 async function reuseLead(){
  if(!chosenLead||busy||existing||!confirmContactChange())return;
  const s=++sequence.current,ref=chosenLead.lead.id;setLookupBusy(true);resetFeedback();
  try{
   const row=await leadApi.detail(ref,p.me.deliveredActions);
   if(s!==sequence.current)return;
   if(row.branchId!==branch.id)throw new Error('This lead is not available in the working branch.');
   setName(row.name);setMobile(row.mobile);setAlternate(row.alternateMobile??'');setLinked(null);setLinkTouched(true);setChosenLead(null);setInfo('Contact copied for a new inquiry. Select a customer if you want to link their profile.');
  }catch(e){if(s===sequence.current)failure(e);}finally{if(s===sequence.current)setLookupBusy(false);}
 }

 function submit(){if(busy)return;setError(null);if(chosenLead){setError({message:'Choose Use contact for new inquiry or Add New Lead before saving.'});return;}if(!contactValid())return;if(!validDay(date)){setError({field:'inquiryDate',message:'Choose a valid inquiry date.'});return;}if(interestMode==='verified'&&!product){setError({field:'interestSkuId',message:'Choose a verified product or enter product interest manually.'});return;}if(interestMode==='manual'&&!manual.trim()){setError({field:'interestText',message:'Enter the product of interest.'});return;}if(!timeline.trim()){setError({field:'expectedTimeline',message:'Enter the expected purchase timeline.'});return;}const fields={name:name.trim(),mobile,alternateMobile:alternate.trim()||null,inquiryDate:date,expectedTimeline:timeline.trim(),notes:notes.trim()||null,...(interestMode==='verified'&&product?{interestSkuId:product.id}:{interestText:manual.trim()})};if(existing)mutation.submit({...fields,expectedVersion:existing.version,...(linkTouched?{customerId:linked?.id??null}:{})});else mutation.submit({...fields,branchId:branch.id,...(linked?{customerId:linked.id}:{})});}
 return <main className="workspace-content enterprise-admin lead-workspace"><FormPage embedded size="wide" className="lead-editor-page lead-contact-editor"><Title title={existing?'Edit lead':'Create new lead'} subtitle={branch.name} back={busy?undefined:()=>p.onNavigate(backPath)}/><FormPanel><div className="lead-form-heading"><span className="lead-profile-avatar"><WorkspaceIcon name="personAdd"/></span><div><h2>{existing?'Update inquiry':'Create new lead'}</h2><p>Capture contact and product interest in one place.</p></div></div><UnknownActions mutation={mutation}/><Alert value={formError&&(!formError.field||!['name','mobile','alternateMobile','inquiryDate','expectedTimeline','notes',interestMode==='verified'?'interestSkuId':'interestText'].includes(formError.field))?formError:null}/>{mutation.state==='pending'&&<Busy message="Saving inquiry…"/>}
 <form className="admin-form centered-form-body lead-form" noValidate onSubmit={e=>{e.preventDefault();submit();}}>
 {(!existing||canLink||canViewCustomers)&&<section className="lead-contact-picker"><div className="lead-contact-picker-row"><SearchableSelect<LeadContactOption> id="lead-contact" label={existing?'Existing customer':'Lead / Customer'} value={chosenLead?.id??(linked?'customer:'+linked.id:'')} selectedLabel={chosenLead?.name??linked?.name} placeholder={existing?'Select existing customer':'Select lead or customer'} searchPlaceholder={existing&&!canViewCustomers?'Enter full mobile number':'Search by name or mobile number'} minSearchLength={2} disabled={busy} load={searchContacts} optionGroup={row=>row.kind==='lead'?'Existing leads':'Existing customers'} optionContent={row=><span className="lead-contact-option"><span className={'lead-contact-initials '+(row.kind==='customer'?'lead-contact-customer':'')} aria-hidden="true">{row.name.trim().split(/\s+/).slice(0,2).map(n=>n[0]).join('').toUpperCase()}</span><span className="lead-contact-option-main"><strong>{row.name}</strong><small>{row.kind==='lead'?row.lead.mobileDisplay+' · '+row.lead.interestLabel:row.customer.mobileDisplay}</small></span>{row.kind==='lead'?<LeadBadge status={row.lead.status} compact/>:<span className="lead-contact-type">Customer</span>}</span>} onSearchChange={v=>{contactSearch.current=v;}} onChange={(_,row)=>{void selectContact(row);}} onError={e=>{if(notice(e).status===401)p.onUnauthorized();}} errorMessage={e=>notice(e).message}/>
 {!existing?<button type="button" className="secondary-button lead-add-contact" disabled={busy} onClick={manualContact}><WorkspaceIcon name="personAdd"/> Add New Lead</button>:linked&&<button type="button" className="secondary-button lead-add-contact" disabled={busy} onClick={manualContact}>Remove link</button>}</div>
 <p className="lead-muted">{existing?(canViewCustomers?'Search customers by name or mobile number.':'Enter the complete mobile number to link a customer.'):canViewCustomers?'Search leads or customers by name or mobile number.':canLink?'Search leads by name or full mobile number. Existing customers require a complete mobile number.':'Search leads by name or full mobile number, or enter a new contact.'}</p>
 {chosenLead&&<div className="lead-contact-choice"><div><strong>{chosenLead.name}</strong><small>{chosenLead.lead.interestLabel} · {leadStatusLabel[chosenLead.lead.status]}</small></div><div className="lead-contact-choice-actions"><button type="button" className="secondary-button" disabled={busy} onClick={()=>p.onNavigate(ROOT+'/'+chosenLead.lead.id)}>View lead</button><button type="button" className="primary-button" disabled={busy} onClick={()=>void reuseLead()}>Use contact for new inquiry</button><button type="button" className="text-button" disabled={busy} onClick={()=>{setChosenLead(null);resetFeedback();}}>Cancel selection</button></div></div>}
 {linked&&<p className="lead-contact-linked" role="status">Linked customer: {linked.name} · {linked.mobileDisplay}</p>}
 {info&&<p className="lead-contact-linked" role="status">{info}</p>}</section>}
 <div className="lead-form-section"><h2>Contact information</h2><p className="lead-muted">{linked?'Contact details are linked to the selected customer.':'Enter contact details for this inquiry.'}</p></div><Field label="Full name *" id="lead-name" error={fieldError('name','lead-name')}><input ref={nameInput} id="lead-name" className="admin-input" placeholder="Enter full name" required maxLength={120} value={name} disabled={busy||!!linked} onChange={e=>{setName(e.target.value);setError(null);mutation.clearError();}}/></Field><Field label="Mobile number *" id="lead-mobile" error={fieldError('mobile','lead-mobile')}><input id="lead-mobile" type="tel" className="admin-input" placeholder="10-digit Indian mobile number" required inputMode="tel" maxLength={40} value={mobile} disabled={busy||!!linked} onChange={e=>{setMobile(e.target.value);setError(null);mutation.clearError();}}/></Field><Field label="Alternate mobile (optional)" id="lead-alternate" error={fieldError('alternateMobile','lead-alternate')}><input id="lead-alternate" type="tel" className="admin-input" placeholder="Alternate contact number" inputMode="tel" maxLength={40} value={alternate} disabled={busy} onChange={e=>{setAlternate(e.target.value);setError(null);mutation.clearError();}}/></Field><div className="lead-form-section"><h2>Inquiry information</h2><p className="lead-muted">Choose a product or describe the customer's interest.</p></div><fieldset className="lead-interest-field"><legend>Product interest *</legend><div className="lead-interest-options"><label><input type="radio" name="lead-interest-mode" checked={interestMode==='verified'} disabled={busy} onChange={()=>{setInterestMode('verified');setError(null);mutation.clearError();}}/>Select verified product</label><label><input type="radio" name="lead-interest-mode" checked={interestMode==='manual'} disabled={busy} onChange={()=>{setInterestMode('manual');setError(null);mutation.clearError();}}/>Enter manually</label></div>
 {interestMode==='verified'?<><SearchableSelect label="Verified product" id="lead-product-search" value={product?.id??''} selectedLabel={product?.label} placeholder="Search and select a product" clearLabel="Clear selected product" disabled={busy} invalid={formError?.field==='interestSkuId'} describedBy={formError?.field==='interestSkuId'?'lead-product-error':undefined} load={async search=>{const r=await leadApi.products(branch.id,search,action);return {items:r.items.map(item=>({...item,name:item.label})),nextCursor:null};}} onChange={(_,row)=>{setProduct(row?{id:row.id,label:row.label}:null);setError(null);mutation.clearError();}} errorMessage={e=>notice(e).message} onError={e=>{if(notice(e).status===401)p.onUnauthorized();}}/>{formError?.field==='interestSkuId'&&<p className="lead-inline-error" id="lead-product-error" role="alert">{formError.message}</p>}</>:<Field label="Manual product interest" id="lead-manual" error={fieldError('interestText','lead-manual')}><input id="lead-manual" className="admin-input" placeholder="e.g. LG Smart TV" required maxLength={240} value={manual} disabled={busy} onChange={e=>{setManual(e.target.value);setError(null);mutation.clearError();}}/></Field>}
 </fieldset><Field label="Inquiry date *" id="lead-date" error={fieldError('inquiryDate','lead-date')}><input type="date" id="lead-date" className="admin-input" required value={date} disabled={busy} onChange={e=>{setDate(e.target.value);setError(null);mutation.clearError();}}/></Field><Field label="Expected purchase timeline *" id="lead-timeline" error={fieldError('expectedTimeline','lead-timeline')}><input id="lead-timeline" className="admin-input" placeholder="e.g. Within 7 days" required maxLength={120} value={timeline} disabled={busy} onChange={e=>{setTimeline(e.target.value);setError(null);mutation.clearError();}}/></Field><Field label="Notes (optional)" id="lead-notes" error={fieldError('notes','lead-notes')}><textarea id="lead-notes" className="admin-textarea" placeholder="Enter inquiry details" rows={4} maxLength={2000} value={notes} disabled={busy} onChange={e=>{setNotes(e.target.value);setError(null);mutation.clearError();}}/></Field><p className="lead-form-note">Creating a lead records the inquiry only. No customer, invoice or payment is automatically created.</p><div className="lead-actions lead-form-footer"><button type="button" className="secondary-button" disabled={busy} onClick={()=>p.onNavigate(backPath)}>Cancel</button><button className="primary-button" disabled={busy||!!chosenLead}>{mutation.state==='pending'?'Saving…':existing?'Save changes':'Create lead'}</button></div></form></FormPanel></FormPage></main>;
}
type LeadActionMode='assign'|'followup'|'status';
function Detail({p,refValue,initialMode}:{p:Props;refValue:string;initialMode?:LeadActionMode}){
 const [row,setRow]=useState<LeadDetail|null>(null),[history,setHistory]=useState<LeadHistoryPage|null>(null),[busy,setBusy]=useState(true),[err,setErr]=useState<Notice|null>(null),[rev,setRev]=useState(0),[cursor,setCursor]=useState<string|undefined>();
 const canHistory=p.me.deliveredActions.includes('leads.history');
 useEffect(()=>{let active=true;setRow(null);setHistory(null);setErr(null);setBusy(true);void leadApi.detail(refValue,p.me.deliveredActions).then(async v=>{if(!active)return;setRow(v);if(canHistory){const h=await leadApi.history(refValue,cursor);if(active)setHistory(h);}}).catch(e=>{if(active){const n=notice(e);setErr(n);if(n.status===401){setRow(null);p.onUnauthorized();}else if(n.status===403||n.status===404)setRow(null);}}).finally(()=>{if(active)setBusy(false);});return()=>{active=false;};},[refValue,p.me.policyVersion,rev,cursor,canHistory]);
 return <main className="workspace-content enterprise-admin lead-workspace"><Title title="Lead details" subtitle={row?row.branchName+' · '+leadStatusLabel[row.status]:undefined} back={()=>p.onNavigate(ROOT)} action={<button className="secondary-button" disabled={busy} onClick={()=>setRev(v=>v+1)}>Refresh</button>}/>{busy&&<Busy message="Loading inquiry…"/>}<Alert value={err}/>{row&&<div className="lead-profile"><section className="workspace-card lead-profile-header"><div className="lead-profile-person"><span className="lead-profile-avatar" aria-hidden="true">{row.name.trim().split(/\s+/).slice(0,2).map(n=>n[0]).join('').toUpperCase()}</span><div><h2>{row.name}</h2><p>{row.branchName}</p><LeadBadge status={row.status}/></div></div><div className="lead-actions lead-profile-actions"><a className="secondary-button lead-call" href={'tel:'+row.mobile}>Call customer</a>{row.allowedActions.includes('leads.edit')&&<button className="primary-button" onClick={()=>p.onNavigate(ROOT+'/'+row.id+'/edit')}>Edit details</button>}</div></section><LeadActions p={p} row={row} initialMode={initialMode} refresh={()=>{if(initialMode)p.onNavigate(ROOT+'/'+row.id);else{setCursor(undefined);setRev(v=>v+1);}}}/><section className="workspace-card lead-profile-info"><h2>Inquiry information</h2><div className="lead-detail-grid"><ReadField label="Mobile" value={row.mobile}/><ReadField label="Alternate mobile" value={row.alternateMobile??'Not provided'}/><ReadField label="Inquiry date" value={dateLabel(row.inquiryDate)}/><ReadField label="Product interest" value={row.interestLabel}/><ReadField label="Expected timeline" value={row.expectedTimeline}/><ReadField label="Assigned employee" value={<>{row.assignedName??'Not assigned'}{row.assigneeActive===false&&<span role="status" className="lead-assignee-warning">The previous assignee is no longer eligible. Assignment history is retained.</span>}</>}/><ReadField label="Next follow-up" value={row.followupAt?<>{timeLabel(row.followupAt)}{Date.parse(row.followupAt)<Date.now()&&<span className="lead-followup-warning">Overdue</span>}</>:'Not scheduled'}/><ReadField label="Status" value={leadStatusLabel[row.status]}/></div>{row.notes&&<ReadField label="Notes" value={row.notes}/>}</section>{history&&<section className="workspace-card lead-profile-info lead-timeline"><h2>Activity timeline</h2>{history.items.map(h=><article className="lead-timeline-entry" key={h.version}><span className="lead-timeline-dot" aria-hidden="true"><WorkspaceIcon name="history"/></span><div><strong>{h.action==='CREATE'?'Inquiry created':h.action==='EDIT'?'Inquiry edited':h.action==='ASSIGN'?'Assignment updated':h.action==='FOLLOWUP'?'Follow-up scheduled':'Status updated'}</strong><p>{timeLabel(h.at)} · {leadStatusLabel[h.newState.status]}</p>{h.action==='ASSIGN'&&<p>Employee: {h.newState.assignedName??'Not assigned'}</p>}{h.newState.followupAt&&<p>{h.newState.status==='FOLLOW_UP_SCHEDULED'?'Scheduled for':'Previous appointment'}: {timeLabel(h.newState.followupAt)}</p>}</div></article>)}{(cursor||history.nextCursor)&&<div className="lead-actions">{cursor&&<button className="secondary-button" onClick={()=>setCursor(undefined)}>First page</button>}{history.nextCursor&&<button className="secondary-button" onClick={()=>setCursor(history.nextCursor??undefined)}>Next page</button>}</div>}</section>}</div>}</main>;
}

/** Native modal focus containment and Escape; pending/unknown operations remain recoverable. */
function LeadActionDialog({title,locked,onClose,children}:{title:string;locked:boolean;onClose:()=>void;children:ReactNode}){
 const dialog=useRef<HTMLDialogElement>(null),heading=useId(),latest=useRef({onClose,locked});
 useLayoutEffect(()=>{latest.current={onClose,locked};},[onClose,locked]);
 useLayoutEffect(()=>{
  const d=dialog.current;if(!d)return;
  const trigger=document.activeElement instanceof HTMLElement?document.activeElement:null;
  if(document.documentElement.dataset.privateSuspended!=='true'&&!d.open)d.showModal();
  const observer=new MutationObserver(()=>{if(document.documentElement.dataset.privateSuspended==='true'){if(d.open)d.close();}else if(d.isConnected&&!d.open)d.showModal();});
  observer.observe(document.documentElement,{attributes:true,attributeFilter:['data-private-suspended']});
  return()=>{observer.disconnect();if(d.open)d.close();if(document.documentElement.dataset.privateSuspended!=='true'&&trigger?.isConnected)trigger.focus({preventScroll:true});};
 },[]);
 return <dialog ref={dialog} aria-labelledby={heading} className="lead-action-dialog" onCancel={e=>{e.preventDefault();if(!latest.current.locked)latest.current.onClose();}}>
 <header className="lead-dialog-header"><h2 id={heading}>{title}</h2><button type="button" className="text-button lead-dialog-close" aria-label="Close dialog" disabled={locked} onClick={onClose}><WorkspaceIcon name="close"/></button></header>
 {children}
 </dialog>;
}
function LeadActions({p,row,refresh,initialMode}:{p:Props;row:LeadDetail;refresh:()=>void;initialMode?:LeadActionMode}){
 const permitted=(action:string)=>p.me.deliveredActions.includes(action)&&row.allowedActions.includes(action);
 const initial=initialMode&&permitted('leads.'+initialMode)?initialMode:null;
 const [mode,setMode]=useState<LeadActionMode|null>(initial),[employee,setEmployee]=useState<string|undefined>(),[appointment,setAppointment]=useState(''),[status,setStatus]=useState<LeadStatus|''>(()=>leadStatusChoices(permitted('leads.followup')).includes(row.status)?row.status:''),[error,setError]=useState<Notice|null>(null);
 const dirty=mode==='assign'?employee!==undefined:mode==='followup'?!!appointment:mode==='status'?!!status&&status!==row.status:false;
 const releaseDraft=useUnsavedDraft(dirty);
 function confirmed(){releaseDraft();setMode(null);refresh();}
 const a=useLogicalMutation<Omit<LeadAssignment,'requestKey'>>('leads.assign',body=>leadApi.assign(row.id,body,p.me.csrfToken),confirmed,p.onUnauthorized,p.me.user.id,row.id,(key,action,body)=>leadApi.recover(row.id,key,action,body.expectedVersion));
 const f=useLogicalMutation<Omit<LeadFollowup,'requestKey'>>('leads.followup',body=>leadApi.followup(row.id,body,p.me.csrfToken),confirmed,p.onUnauthorized,p.me.user.id,row.id,(key,action,body)=>leadApi.recover(row.id,key,action,body.expectedVersion));
 const s=useLogicalMutation<Omit<LeadStatusChange,'requestKey'>>('leads.status',body=>leadApi.status(row.id,body,p.me.csrfToken),confirmed,p.onUnauthorized,p.me.user.id,row.id,(key,action,body)=>leadApi.recover(row.id,key,action,body.expectedVersion));
 const locked=a.locked||f.locked||s.locked;
 function open(next:LeadActionMode){if(locked||!permitted('leads.'+next))return;setError(null);a.clearError();f.clearError();s.clearError();setMode(next);setEmployee(undefined);setAppointment('');setStatus(leadStatusChoices(permitted('leads.followup')).includes(row.status)?row.status:'');}
 function close(){if(locked||!confirmDraftDiscard(dirty))return;releaseDraft();setMode(null);setError(null);if(initialMode)p.onNavigate(ROOT+'/'+row.id);}
 function saveAssignment(){if(locked||!permitted('leads.assign')||employee===undefined)return;a.submit({employeeId:employee===''?null:employee,expectedVersion:row.version});}
 function saveFollowup(){if(locked||!permitted('leads.followup'))return;const v=appointment;
  if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v)||!validDay(v.slice(0,10))||!Number.isFinite(Date.parse(v+':00+05:30'))){setError({field:'lead-appointment',message:'Choose a valid follow-up date and time.'});return;}
  setError(null);f.submit({followupAt:v+':00+05:30',expectedVersion:row.version});
 }
 function saveStatus(){if(locked||!permitted('leads.status')||!status)return;if(status==='FOLLOW_UP_SCHEDULED'){if(permitted('leads.followup'))open('followup');else setError({message:'Follow-up scheduling permission and a new date and time are required.'});return;}s.submit({status,expectedVersion:row.version});}
 const activeMode=mode&&permitted('leads.'+mode)?mode:null;
 const feedback=<><UnknownActions mutation={a}/><UnknownActions mutation={f}/><UnknownActions mutation={s}/><Alert value={a.error}/><Alert value={f.error}/><Alert value={s.error}/><Alert value={error?.field==='lead-appointment'?null:error}/>{(a.state==='pending'||f.state==='pending'||s.state==='pending')&&<Busy message="Confirming inquiry change…"/>}</>;
 if(!['leads.assign','leads.followup','leads.status'].some(permitted)&&!locked)return initialMode?<Alert value={{message:'You do not have permission for this lead action.'}}/>:null;
 return <section className="workspace-card lead-profile-info"><h2>Manage lead</h2>
 {initialMode&&!initial&&<Alert value={{message:'You do not have permission for this lead action.'}}/>}
 {!activeMode&&feedback}
 <div className="lead-actions lead-manage-actions">{permitted('leads.followup')&&<button className="primary-button" disabled={locked} onClick={()=>open('followup')}><WorkspaceIcon name="calendar"/>{row.followupAt?'Reschedule follow-up':'Schedule follow-up'}</button>}{permitted('leads.assign')&&<button className="secondary-button" disabled={locked} onClick={()=>open('assign')}><WorkspaceIcon name="personAdd"/>Assign employee</button>}{permitted('leads.status')&&<button className="secondary-button" disabled={locked} onClick={()=>open('status')}><WorkspaceIcon name="refresh"/>Update status</button>}</div>
 {activeMode&&<LeadActionDialog title={activeMode==='assign'?'Assign employee':activeMode==='followup'?(row.followupAt?'Reschedule follow-up':'Schedule follow-up'):'Update status'} locked={locked} onClose={close}>
 {feedback}
 {activeMode==='assign'&&<div className="lead-dialog-body"><p className="lead-muted">Only currently eligible employees in {row.branchName} are available.</p><ReadField label="Current assignment" value={row.assignedName??'Not assigned'}/><SearchableSelect<LeadEmployeeOption> label="Employee" id="lead-employee" value={employee??''} placeholder={employee===''?'Remove assignment':'Choose eligible employee'} clearLabel="Remove assignment" disabled={locked} load={async search=>{const x=await leadApi.employees(row.branchId,search);return {items:x.items,nextCursor:null};}} onChange={id=>{setEmployee(id);a.clearError();}} errorMessage={e=>notice(e).message} onError={e=>{setEmployee(undefined);if(notice(e).status===401)p.onUnauthorized();}}/><div className="lead-actions lead-form-footer"><button className="secondary-button" disabled={locked} onClick={close}>Cancel</button><button className="primary-button" disabled={locked||employee===undefined} onClick={saveAssignment}>Save assignment</button></div></div>}
 {activeMode==='followup'&&<div className="lead-dialog-body"><p className="lead-muted">Choose an appointment in Indian Standard Time. No automatic reminder is sent.</p>{row.followupAt&&<ReadField label="Current follow-up" value={timeLabel(row.followupAt)}/>}<Field label="Follow-up date and time (IST)" id="lead-appointment" error={error}><input type="datetime-local" className="admin-input" id="lead-appointment" value={appointment} disabled={locked} onChange={e=>{setAppointment(e.target.value);setError(null);f.clearError();}}/></Field><div className="lead-actions lead-form-footer"><button className="secondary-button" disabled={locked} onClick={close}>Cancel</button><button className="primary-button" disabled={locked} onClick={saveFollowup}>Save follow-up</button></div></div>}
 {activeMode==='status'&&<div className="lead-dialog-body"><p className="lead-muted">Converted updates the lead status only; no sale, invoice or payment is created.</p><Field label="Status" id="lead-change-status"><select className="admin-select" id="lead-change-status" value={status} disabled={locked} onChange={e=>{setStatus(e.target.value as LeadStatus|'');s.clearError();}}><option value="" disabled>Choose status</option>{leadStatusChoices(permitted('leads.followup')).map(k=><option value={k} key={k}>{leadStatusLabel[k]}</option>)}</select></Field><div className="lead-actions lead-form-footer"><button className="secondary-button" disabled={locked} onClick={close}>Cancel</button><button className="primary-button" disabled={locked||!status||!leadStatusChoices(permitted('leads.followup')).includes(status)} onClick={saveStatus}>{status==='FOLLOW_UP_SCHEDULED'?'Choose appointment':'Save status'}</button></div></div>}
 </LeadActionDialog>}</section>;
}
