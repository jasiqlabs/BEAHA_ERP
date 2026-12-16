import {useDebouncedSearch} from '../../shared/use-debounced-search.ts';
import {useViewPreference} from '../../shared/view-preferences.tsx';
import {DirectoryTable,DirectoryRecordName} from '../../shared/DirectoryTable.tsx';
import {SummaryCards} from '../../shared/DirectorySummary.tsx';
import type {SummaryMetric} from '../../shared/DirectorySummary.tsx';
import {FormPage,FormPanel} from '../../shared/FormLayout.tsx';
import {RecordActions} from '../identity/RecordActions.tsx';
import {WorkspaceIcon} from '../../shared/WorkspaceIcon.tsx';
import {useActiveReadRefresh} from '../../shared/use-active-read-refresh.ts';
import {useEffect,useRef,useState} from 'react';
import type {AuthMe,CustomerMinimal,CustomerDirectoryItem,CustomerPage,LocationOption} from '@beaha/contracts';
import {Alert,Busy,Title,Field,Pager,UnknownActions,notice,useLogicalMutation,useUnsavedDraft,confirmDraftDiscard} from '../identity/AdminShared.tsx';
import type {Notice} from '../identity/AdminShared.tsx';
import {L,locationApi} from '../locations/location-api.ts';
import {C,customerApi,validMobile} from './customer-api.ts';
import type {CustomerDirectoryFilters} from './customer-api.ts';
import {CustomerRecord} from './CustomerDetail.tsx';
import './customers.css';
type Props={me:AuthMe;path:string;workingLocation?:LocationOption;onNavigate:(path:string)=>void;onUnauthorized:()=>void;onInvoiceHistory?:(customerId:string)=>void};
type Scope=Props&{branch:LocationOption};
type Mode='directory'|'lookup'|'create';
const has=(me:AuthMe,a:string)=>me.deliveredActions.includes(a);
const initial=(me:AuthMe):Mode=>has(me,C.view)?'directory':has(me,C.lookup)?'lookup':'create';
const emptyFilters:CustomerDirectoryFilters={createdPeriod:'',purchaseActivity:'',storeCredit:''};
const dateFormat=new Intl.DateTimeFormat('en-IN',{day:'2-digit',month:'short',year:'numeric',timeZone:'Asia/Kolkata'});
function customerAddress(row:CustomerDirectoryItem){
 if(row.address===undefined)return <span className="customer-muted">Not available</span>;
 if(row.address===null||!row.address.trim())return <span className="customer-muted">Not provided</span>;
 if([...row.address].length<=60&&!row.address.includes("\n"))return <span className="customer-address-full">{row.address}</span>;
 return <details className="customer-address-disclosure"><summary><span className="customer-address">{row.address}</span><span className="customer-address-expand">Full address</span></summary><p>{row.address}</p></details>;
}

function Unavailable({onHome}:{onHome:()=>void}){return <section className="workspace-card customer-card"><h2>Customer unavailable</h2><p role="alert">The requested customer or action is unavailable in your authorized context. No customer information is disclosed.</p><button className="secondary-button" onClick={onHome}>Return home</button></section>;}
function Result({item,title,done,note,open}:{item:CustomerMinimal|null;title:string;done:()=>void;note?:string;open?:()=>void}){
 return <section className="workspace-card customer-card customer-result" aria-label={title}><span className="customer-state-icon" aria-hidden="true"><WorkspaceIcon name="user"/></span><h2 role="status">{title}</h2>{item?<dl className="customer-details"><div><dt>Name</dt><dd>{item.name}</dd></div><div><dt>Mobile</dt><dd>{item.mobileDisplay}</dd></div></dl>:<p>The original request is confirmed. Search again using your authorized customer access if you need current details.</p>}{note&&<p className="workspace-note">{note}</p>}<div className="admin-actions">{open&&<button className="primary-button" onClick={open}>Open customer</button>}<button className={open?"secondary-button":"primary-button"} onClick={done}>Done</button></div></section>;
}
function Lookup({me,branch,onUnauthorized,onNavigate,mobile,setMobile,create}:{scope?:never}&Scope&{mobile:string;setMobile:(v:string)=>void;create:()=>void}){
 const [state,setState]=useState<'idle'|'busy'|'found'|'missing'>('idle'),[item,setItem]=useState<CustomerMinimal|null>(null),[error,setError]=useState<Notice|null>(null);
 const seq=useRef(0),busy=useRef(false);
 useEffect(()=>()=>{seq.current++;},[]);
 function reset(){seq.current++;busy.current=false;setItem(null);setError(null);setState('idle');}
 async function submit(){
  if(busy.current)return;setItem(null);setError(null);
  if(!validMobile(mobile)){setError({field:'mobile',message:'Enter a valid 10-digit Indian mobile number.'});setState('idle');return;}
  const id=++seq.current;busy.current=true;setState('busy');
  try{const result=await customerApi.lookup(branch.id,mobile);if(id!==seq.current)return;setItem(result);setState(result?'found':'missing');}
  catch(e){if(id!==seq.current)return;const n=notice(e);setError(n);setState('idle');if(n.status===401)onUnauthorized();}
  finally{if(id===seq.current)busy.current=false;}
 }
 if(error?.status===403||error?.status===404)return <Unavailable onHome={()=>onNavigate('/home')}/>;
 if(error?.status===429)return <section className="workspace-card customer-card"><h2>Lookup temporarily limited</h2><Alert value={error}/><p>No search results returned. Wait before trying the exact mobile lookup again.</p><button className="secondary-button" onClick={reset}>Return to lookup</button></section>;
 if(state==='found'&&item)return <Result item={item} title="Customer found" open={[C.view,C.edit,C.correct].some(a=>has(me,a))?()=>onNavigate('/customers/'+item.id):undefined} done={()=>{setMobile('');reset();}}/>;
 if(state==='missing')return <section className="workspace-card customer-card"><h2>No customer found</h2><p role="status">No customer matches this mobile number.</p><div className="admin-actions">{has(me,C.create)&&<button className="primary-button" onClick={create}>Create customer</button>}<button className="secondary-button" onClick={reset}>Return to lookup</button></div></section>;
 return <FormPage embedded size="compact"><FormPanel><div className="customer-form-heading"><span className="customer-state-icon" aria-hidden="true"><WorkspaceIcon name="search"/></span><h2>Find an existing customer</h2><p>Enter the complete mobile number to look up one customer.</p></div><form className="admin-form customer-form centered-form-body" aria-label="Exact mobile lookup" onSubmit={e=>{e.preventDefault();void submit();}}><Field id="mobile" label="Mobile number" error={error}><input id="mobile" type="tel" inputMode="tel" autoComplete="off" maxLength={40} placeholder="Enter mobile number" className="admin-input" aria-invalid={error?.field==='mobile'} value={mobile} disabled={state==='busy'} onChange={e=>{setMobile(e.target.value);setError(null);}}/></Field><p className="workspace-note">Lookup only. Search one exact mobile number.</p>{error&&error.field!=='mobile'&&<Alert value={error}/>}<div className="admin-actions"><button type="submit" className="primary-button" disabled={state==='busy'}>{state==='busy'?'Finding customer…':'Find customer'}</button></div></form></FormPanel></FormPage>;
}
type DirectoryState={search:string;setSearch:(value:string)=>void;q:string;setQ:(value:string)=>void;rawFilters:CustomerDirectoryFilters;setFilters:(value:CustomerDirectoryFilters)=>void};
function Directory({branch,me,onUnauthorized,onNavigate,open,search,setSearch,q,setQ,rawFilters,setFilters}:Scope&DirectoryState&{open:(r:CustomerMinimal)=>void}){
 const [stack,setStack]=useState<(string|null)[]>([null]),[rev,setRev]=useState(0);
 const canPurchase=has(me,'sales.history.view'),canCredit=has(me,C.lookup)&&has(me,'wallet.balance_view');
 const filters:CustomerDirectoryFilters={createdPeriod:rawFilters.createdPeriod,purchaseActivity:canPurchase?rawFilters.purchaseActivity:'',storeCredit:canCredit?rawFilters.storeCredit:''};
 const cursor=stack.at(-1)??null,requestKey=JSON.stringify([branch.id,me.user.id,me.policyVersion,q,filters,cursor,rev]);
 const [result,setResult]=useState<{key:string;data:CustomerPage|null;error:Notice|null}>({key:'',data:null,error:null});
 useEffect(()=>{let live=true;void customerApi.list(branch.id,q,cursor,filters).then(data=>{if(live)setResult({key:requestKey,data,error:null});}).catch(e=>{if(live){const n=notice(e);setResult({key:requestKey,data:null,error:n});if(n.status===401)onUnauthorized();}});return()=>{live=false;};},[requestKey]);
 const current=result.key===requestKey?result:null,summary=current?.data?.summary;
 useActiveReadRefresh(!!current,()=>setRev(n=>n+1));
 useDebouncedSearch(search,q,value=>apply(value));
 function apply(value:string,next:CustomerDirectoryFilters=filters){setQ(value.trim());setFilters(next);setStack([null]);setRev(n=>n+1);}
 function filter(patch:Partial<CustomerDirectoryFilters>){apply(search,{...filters,...patch});}
 function reset(){setSearch('');apply('',emptyFilters);}
 const active=Object.values(filters).some(Boolean);
 const cards:SummaryMetric[]=[
  {key:'total',label:'Total customers',value:summary?.total,icon:'users',description:'Matching customer profiles',selected:!active,onSelect:()=>apply(search,emptyFilters),disabled:!summary},
  {key:'new',label:'New this month',value:summary?.newThisMonth,icon:'personAdd',description:'Created this calendar month',selected:filters.createdPeriod==='this_month',onSelect:()=>filter({createdPeriod:filters.createdPeriod==='this_month'?'':'this_month'}),disabled:!summary},
 ];
 if(canPurchase)cards.push({key:'purchase',label:'Purchasing customers',value:summary?.purchasingCustomers,icon:'cart',description:'Completed purchases in assigned branches',selected:filters.purchaseActivity==='purchased',onSelect:()=>filter({purchaseActivity:filters.purchaseActivity==='purchased'?'':'purchased'}),disabled:summary?.purchasingCustomers===undefined});
 if(canCredit)cards.push({key:'credit',label:'Customers with store credit',value:summary?.storeCreditCustomers,icon:'wallet',description:'Positive central wallet balance',selected:filters.storeCredit==='positive',onSelect:()=>filter({storeCredit:filters.storeCredit==='positive'?'':'positive'}),disabled:summary?.storeCreditCustomers===undefined});
 if(current?.error&&(current.error.status===403||current.error.status===404))return <Unavailable onHome={()=>onNavigate('/home')}/>;
 const pager=current?.data?<Pager count={current.data.items.length} total={summary?.total} pageNumber={stack.length} previous={stack.length>1} next={!!current.data.nextCursor} busy={false} onPrevious={()=>setStack(s=>s.length>1?s.slice(0,-1):s)} onNext={()=>{const next=current.data?.nextCursor;if(next)setStack(s=>[...s,next]);}}/>:null;
 return <><div className="customer-directory-summary" data-metric-count={cards.length}><SummaryCards cards={cards} busy={!current} caption={!current?'Loading customer totals…':!summary?'Totals unavailable. Refresh to try again.':'Counts reflect matching authorized customers across all pages. Select a card to filter the directory.'} label="Customer metrics"/></div>
 <form className="workspace-card enterprise-filter-panel customer-filter-panel" onSubmit={e=>{e.preventDefault();apply(search);}}>
 <div className="customer-filter-heading"><div><h2>All customers</h2><p>Search and filter shared customer profiles.</p></div><button type="button" className="secondary-button" disabled={!search&&!active} onClick={reset}>Clear filters</button></div>
 <div className="customer-filter-grid">
 <Field id="customer-search" label="Search customers"><div className="customer-search-field"><WorkspaceIcon name="search"/><input id="customer-search" type="search" className="admin-input" placeholder="Name or full mobile number" maxLength={120} value={search} onChange={e=>setSearch(e.target.value)}/></div></Field>
 <Field id="customer-created" label="Date added"><select id="customer-created" className="admin-select" value={filters.createdPeriod} onChange={e=>filter({createdPeriod:e.target.value as CustomerDirectoryFilters['createdPeriod']})}><option value="">All dates</option><option value="this_month">This month</option><option value="last_month">Last month</option></select></Field>
 {canPurchase&&<Field id="customer-purchase" label="Purchase activity"><select id="customer-purchase" className="admin-select" value={filters.purchaseActivity} onChange={e=>filter({purchaseActivity:e.target.value as CustomerDirectoryFilters['purchaseActivity']})}><option value="">All customers</option><option value="purchased">Has purchases</option><option value="not_purchased">No purchases in assigned branches</option></select></Field>}
 {canCredit&&<Field id="customer-credit" label="Store credit"><select id="customer-credit" className="admin-select" value={filters.storeCredit} onChange={e=>filter({storeCredit:e.target.value as CustomerDirectoryFilters['storeCredit']})}><option value="">All balances</option><option value="positive">Has store credit</option><option value="none">No store credit</option></select></Field>}
 </div><p className="customer-filter-help">Search by the start of a name or a complete mobile number.{canPurchase?' Purchase activity is limited to your assigned branches.':''}</p></form>
 {!current?<Busy message="Loading customers…"/>:current.error?<section className="workspace-card customer-card"><Alert value={current.error}/><button className="secondary-button" onClick={()=>apply(q)}>Refresh</button></section>:current.data&&<>{current.data.items.length?<DirectoryTable label="Customers" rows={current.data.items} columns={[
 {key:'name',label:'Customer',primary:true,render:r=><DirectoryRecordName name={r.name} avatar onOpen={()=>open(r)}/>},
 {key:'mobile',label:'Mobile',render:r=>r.mobileDisplay},
 {key:'address',label:'Address',render:customerAddress},
 {key:'created',label:'Created on',render:r=>r.createdAt?dateFormat.format(new Date(r.createdAt)):<span className="customer-muted">Not available</span>},
 {key:'actions',label:'Actions',render:r=><RecordActions name={r.name} scopeKey={branch.id+'|'+me.policyVersion} onNavigate={onNavigate} onUnauthorized={onUnauthorized} actions={[
 {label:'View details',path:'/customers/'+r.id},
 ...(has(me,C.edit)?[{label:'Edit details',path:'/customers/'+r.id+'/edit'}]:[]),
 ...(has(me,C.correct)?[{label:'Correct mobile',path:'/customers/'+r.id+'/mobile'}]:[])
 ]}/>}
 ]}>{pager}</DirectoryTable>:<section className="workspace-card admin-empty"><h2>{q||active?'No matching customers':'No customers yet'}</h2><p>{q||active?'Try another search or clear your filters.':'Customer profiles will appear here when created.'}</p>{(q||active)&&<button type="button" className="secondary-button" onClick={reset}>Clear filters</button>}{stack.length>1&&pager}</section>}</>}</>;
}
type Draft={name:string;mobile:string;address:string;locationId:string};
export function CustomerCreateForm({me,branch,onUnauthorized,onNavigate,mobile,onCancel,onLookup,onDone}:{scope?:never}&Scope&{mobile:string;onCancel:()=>void;onLookup:(mobile:string)=>void;onDone:(item:CustomerMinimal|null)=>void}){
 const [name,setName]=useState(''),[number,setNumber]=useState(mobile),[address,setAddress]=useState(''),[local,setLocal]=useState<Notice|null>(null);
 const [confirmation,setConfirmation]=useState<{item:CustomerMinimal|null}|null>(null);
 const received=useRef<CustomerMinimal|null>(null);
 const dirtyDraft=!confirmation&&(!!name.trim()||number!==mobile||!!address.trim()),clearDraft=useUnsavedDraft(dirtyDraft);
 const cancel=()=>{if(confirmDraftDiscard(dirtyDraft)){clearDraft();onCancel();}};
 const mutation=useLogicalMutation<Draft>(C.create,async p=>{received.current=null;const r=await customerApi.create(p,me.csrfToken);received.current=r.customer;return r;},()=>{const item=received.current;clearDraft();if(item&&has(me,C.view))onDone(item);else setConfirmation({item});},onUnauthorized,me.user.id,branch.id,async(key,action)=>{received.current=null;return customerApi.operation(key,action);});
 const error=local??mutation.error;
 function submit(){setLocal(null);mutation.clearError();if(!name.trim()){setLocal({field:'name',message:'Enter a customer name.'});return;}if(!validMobile(number)){setLocal({field:'mobile',message:'Enter a valid 10-digit Indian mobile number.'});return;}mutation.submit({name,mobile:number,address,locationId:branch.id});}
 if(confirmation)return <Result item={confirmation.item} title="Customer created" note={!has(me,C.view)?'No directory or edit permission is implied.':undefined} done={()=>onDone(confirmation.item)}/>;
 if(error?.code==='ACCESS_DENIED'||error?.status===403)return <section className="workspace-card customer-card"><h2>Original request unavailable</h2><p role="alert">Your authorization for this action has changed. Do not repeat the change from another branch.</p><button className="secondary-button" onClick={()=>onNavigate('/home')}>Return home</button></section>;
 return <FormPage embedded size="compact" className="customer-editor-page"><button type="button" className="text-button customer-back" disabled={mutation.locked} onClick={cancel}>← Back</button><FormPanel><div className="customer-form-heading customer-form-title"><span className="customer-state-icon" aria-hidden="true"><WorkspaceIcon name="personAdd"/></span><div><h2>Customer information</h2><p>Enter the details needed to create a customer profile.</p></div></div><form className="admin-form customer-form centered-form-body" aria-label="Create customer" noValidate onSubmit={e=>{e.preventDefault();submit();}}><fieldset disabled={mutation.locked}>
 <Field id="name" label="Full name *" error={error}><input id="name" className="admin-input" required placeholder="Enter full name" maxLength={120} autoComplete="off" value={name} aria-invalid={error?.field==='name'} onChange={e=>{setName(e.target.value);setLocal(null);mutation.clearError();}}/></Field>
 <Field id="mobile" label="Mobile number *" error={error?.code==='DUPLICATE_CUSTOMER_MOBILE'?null:error}><input id="mobile" type="tel" inputMode="tel" className="admin-input" required placeholder="Enter 10-digit mobile number" aria-describedby="customer-mobile-help" maxLength={40} autoComplete="off" value={number} aria-invalid={error?.field==='mobile'} onChange={e=>{setNumber(e.target.value);setLocal(null);mutation.clearError();}}/></Field>
 <p id="customer-mobile-help" className="customer-field-help">Indian mobile number, with or without +91.</p>
 <Field id="address" label="Address (optional)" error={error}><textarea id="address" className="admin-textarea" placeholder="House / street, locality, city, state, PIN code" rows={4} maxLength={500} autoComplete="off" value={address} onChange={e=>{setAddress(e.target.value);setLocal(null);mutation.clearError();}}/></Field>
 <div className="customer-form-note"><WorkspaceIcon name="users"/><p><strong>One customer, across branches</strong><br/>Customer profiles are shared centrally. An existing mobile number cannot be registered again.</p></div>
 {error?.code==='DUPLICATE_CUSTOMER_MOBILE'?<section className="customer-inline-error" role="alert"><strong>Mobile already registered</strong><p>No customer was created or changed. Other customer details are not disclosed.</p>{(has(me,C.view)||has(me,C.lookup))&&<button type="button" className="secondary-button" onClick={()=>{clearDraft();onLookup(number);}}>Find existing customer</button>}{!has(me,C.view)&&!has(me,C.lookup)&&<p>Contact an authorized colleague to look up the customer.</p>}</section>:error&&(!error.field||!['name','mobile','address'].includes(error.field))&&<Alert value={error}/>}
 <div className="admin-actions"><button type="button" className="secondary-button" disabled={mutation.locked} onClick={cancel}>Cancel</button><button type="submit" className="primary-button" disabled={mutation.locked}>{mutation.state==='pending'?'Saving customer…':'Save customer'}</button></div></fieldset></form><UnknownActions mutation={mutation}/></FormPanel></FormPage>;
}
function CustomerArea(props:Scope){
 const {me,branch,onNavigate}=props,[mode,setMode]=useState<Mode>(()=>initial(me)),[mobile,setMobile]=useState('');
 const [search,setSearch]=useViewPreference('customers:search',()=>''),[q,setQ]=useViewPreference('customers:applied',()=>''),[rawFilters,setFilters]=useViewPreference<CustomerDirectoryFilters>('customers:filters',()=>emptyFilters);
 function go(next:Mode){setMode(next);}
 function close(){setMobile('');if(initial(me)==='create')onNavigate('/home');else go(initial(me));}
 const title=mode==='directory'?'Customers':mode==='lookup'?'Find customer':'Add customer';
 return <><Title title={title} subtitle={'Working branch: '+branch.name} action={mode!=='create'&&has(me,C.create)?<button className="primary-button customer-add-button" onClick={()=>{setMobile('');go('create');}}><WorkspaceIcon name="personAdd"/> Add customer</button>:undefined}/>
 {mode==='directory'&&has(me,C.view)?<Directory {...props} search={search} setSearch={setSearch} q={q} setQ={setQ} rawFilters={rawFilters} setFilters={setFilters} open={r=>onNavigate('/customers/'+r.id)}/>:mode==='lookup'&&has(me,C.lookup)?<Lookup {...props} mobile={mobile} setMobile={setMobile} create={()=>go('create')}/>:mode==='create'&&has(me,C.create)?<CustomerCreateForm {...props} mobile={mobile} onCancel={close} onLookup={v=>{if(has(me,C.view)){setSearch(v);setQ(v.trim());setFilters(emptyFilters);setMobile('');go('directory');}else{setMobile(v);go('lookup');}}} onDone={item=>{if(item&&has(me,C.view))onNavigate('/customers/'+item.id);else close();}}/>:<Unavailable onHome={()=>onNavigate('/home')}/>}</>;
}
export function CustomerManagement(props:Props){
 const {me,workingLocation,onNavigate,onUnauthorized,path}=props;
 const recordPath=/^\/customers\/([0-9a-f-]{36})(?:\/(edit|mobile))?$/i.exec(path),target=recordPath?.[1];
 const requestedMode=recordPath?.[2]==='edit'?'edit':recordPath?.[2]==='mobile'?'correct':undefined;
 const permitted=(target?[C.view,C.edit,C.correct]:[C.view,C.lookup,C.create]).some(a=>has(me,a))&&has(me,L.context);
 const [refresh,setRefresh]=useState(0);
 const key=me.user.id+'|'+me.policyVersion+'|'+(workingLocation?.id??'')+'|'+permitted+'|'+refresh;
 const [ctx,setCtx]=useState<{key:string;branch:LocationOption|null;error:Notice|null}>({key:'',branch:null,error:null});
 useEffect(()=>{let live=true;if(!permitted||!workingLocation||workingLocation.type!=='BRANCH'){setCtx({key,branch:null,error:null});return;}
 void locationApi.context(workingLocation.id).then(data=>{if(live)setCtx({key,branch:data.policyVersion===me.policyVersion?data.branches.find(b=>b.active&&b.id===workingLocation.id)??null:null,error:null});}).catch(e=>{if(live){const n=notice(e);setCtx({key,branch:null,error:n});if(n.status===401)onUnauthorized();}});return()=>{live=false;};},[key]);
 const current=ctx.key===key?ctx:null;
 return <main className="workspace-content enterprise-admin customer-workspace">{!permitted||(!target&&path!=='/customers')?<Unavailable onHome={()=>onNavigate('/home')}/>:!workingLocation||workingLocation.type!=='BRANCH'?<><Title title="Customers" subtitle="Choose an authorized working branch."/><section className="workspace-card customer-card"><p>Customer operations require an active retail branch, not a warehouse.</p><button className="primary-button" onClick={()=>onNavigate('/working-location')}>Choose working branch</button></section></>:!current?<Busy message="Checking working branch…"/>:current.branch?target?<CustomerRecord key={key+'|'+target} {...props} id={target} branch={current.branch} requestedMode={requestedMode}/>:<CustomerArea key={key} {...props} branch={current.branch}/>:<><Title title="Customers"/><Alert value={current.error}/><section className="workspace-card customer-card"><p>Choose a currently authorized branch before continuing.</p><div className="admin-actions"><button className="secondary-button" onClick={()=>setRefresh(n=>n+1)}>Refresh access</button><button className="secondary-button" onClick={()=>onNavigate('/working-location')}>Change working branch</button></div></section></>}</main>;
}
