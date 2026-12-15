import {useViewPreference} from '../../shared/view-preferences.tsx';
import {useActiveReadRefresh} from '../../shared/use-active-read-refresh.ts';
import {FormInputFault,formInputMessage} from '../../shared/api.ts';
import {useState,useRef} from 'react';
import type {ProductTaxDraft,ProductTaxView} from '@beaha/contracts';
import {Alert,Busy,Field,Footer,Pager,ReadField,Title,UnknownActions,useLogicalMutation,useUnsavedDraft} from '../identity/AdminShared.tsx';
import type {Notice} from '../identity/AdminShared.tsx';
import {DirectoryTable} from '../../shared/DirectoryTable.tsx';
import {LoadingLabel} from '../../shared/Loading.tsx';
import {allowed,can,useCursor,useLoad,Retry,Unavailable,Empty} from './ProductShared.tsx';
import type {Props} from './ProductShared.tsx';
import {R,pricingApi,minorToInput,percentBps} from './pricing-api.ts';
import {TaxReviewPacket,canPrepareTaxPacket} from './TaxReviewPacket.tsx';
import './products.css';
const root='/tax-policies';
const classificationName=(v:ProductTaxDraft['classification'],active=false)=>v==='GST'?(active?'GST':'GST (unverified draft)'):v==='LAWFUL_NON_GST'?(active?'Lawful non-GST':'Lawful non-GST (unverified draft)'):'Unconfigured';
type BpsField='rateBps'|'cgstBps'|'sgstBps'|'igstBps';
const bpsFields:ReadonlyArray<{key:BpsField;label:string}>=[{key:'rateBps',label:'Total GST rate'},{key:'cgstBps',label:'CGST'},{key:'sgstBps',label:'SGST'},{key:'igstBps',label:'IGST'}];
type DraftInput={classification:ProductTaxDraft['classification'];effectiveFrom:string;effectiveTo:string;basis:''|'INCLUSIVE'|'EXCLUSIVE';rates:Record<BpsField,string>};
function initial(row?:ProductTaxView):DraftInput{
 const d=row?.draft;
 return {classification:d?.classification??'UNCONFIGURED',effectiveFrom:d?.effectiveFrom??'',effectiveTo:d?.effectiveTo??'',basis:d?.basis??'',rates:{rateBps:minorToInput(d?.rateBps?.toString()),cgstBps:minorToInput(d?.cgstBps?.toString()),sgstBps:minorToInput(d?.sgstBps?.toString()),igstBps:minorToInput(d?.igstBps?.toString())}};
}
type Save={name:string;draft:ProductTaxDraft;expectedVersion?:string};
function TaxEditor({props,row,onRefresh}:{props:Props;row?:ProductTaxView;onRefresh:()=>void}){
 const {me,onNavigate,onUnauthorized}=props,[name,setName]=useState(row?.name??''),[draft,setDraft]=useState(()=>initial(row)),[local,setLocal]=useState<Notice|null>(null);
 const back=()=>onNavigate(row?root+'/'+row.id:root);
 const permit=can(me,R.taxView)&&(row?allowed(me,row.allowedActions,R.taxManage):can(me,R.taxManage));
 const taxDraft=JSON.stringify([name,draft]),taxDraftInitial=useRef(taxDraft);
 const clearDraft=useUnsavedDraft(taxDraft!==taxDraftInitial.current);
 const m=useLogicalMutation<Save>(R.taxManage,p=>row?pricingApi.patchTax(row.id,{...p,expectedVersion:p.expectedVersion!},me.csrfToken):pricingApi.createTax({name:p.name,draft:p.draft,requestKey:p.requestKey},me.csrfToken),ref=>{clearDraft();onNavigate(root+'/'+ref);},onUnauthorized,me.user.id,'tax|'+(row?.id??'new'),pricingApi.operation);
 const stale=m.error?.code==='STALE_RECORD',locked=m.locked||stale,error=local??m.error;
 function clear(){setLocal(null);if(!stale)m.clearError();}
 function submit(){if(locked||!permit)return;clear();try{
  if(!name.trim())throw new FormInputFault('Enter the tax class name.');
  const gst=draft.classification==='GST',rateBps=gst?percentBps(draft.rates.rateBps):null,cgstBps=gst?percentBps(draft.rates.cgstBps):null,sgstBps=gst?percentBps(draft.rates.sgstBps):null,igstBps=gst?percentBps(draft.rates.igstBps):null;
  if(draft.effectiveTo&&(!draft.effectiveFrom||draft.effectiveTo<=draft.effectiveFrom))throw new FormInputFault('End date must be after the start date.');
  if(rateBps!==null&&cgstBps!==null&&sgstBps!==null&&cgstBps+sgstBps!==rateBps)throw new FormInputFault('Review the combined GST component rates.');
  if(rateBps!==null&&igstBps!==null&&igstBps!==rateBps)throw new FormInputFault('Review the integrated GST rate.');
  m.submit({name:name.trim(),draft:{classification:draft.classification,effectiveFrom:draft.effectiveFrom||null,effectiveTo:draft.effectiveTo||null,rateBps,cgstBps,sgstBps,igstBps,basis:gst?draft.basis||null:null},...(row?{expectedVersion:row.version}:{})});
 }catch(e){setLocal({message:formInputMessage(e,'Review the tax settings.')});}}
 const update=(p:Partial<DraftInput>)=>{setDraft(d=>({...d,...p}));clear();};
 if(!permit)return <Unavailable onBack={back}/>;
 return <><main className="workspace-content product-content"><Title title={row?'Edit tax draft':'Create tax class'} subtitle="Configuration only — not an active tax rule" back={m.locked?undefined:back}/>
 <form id="tax-form" className="workspace-card admin-form product-form" onSubmit={e=>{e.preventDefault();submit();}}>
 <ReadField label="Tax policy status" value="Not configured"/>
 <Field label="Class name" id="name" error={error}><input id="name" className="admin-input" value={name} maxLength={120} required disabled={locked} onChange={e=>{setName(e.target.value);clear();}}/></Field>
 <Field label="Proposed classification" id="classification" error={error}><select id="classification" className="admin-select" value={draft.classification} disabled={locked} onChange={e=>update({classification:e.target.value as DraftInput['classification'],...(e.target.value==='GST'?{}:{basis:'',rates:{rateBps:'',cgstBps:'',sgstBps:'',igstBps:''}})})}><option value="UNCONFIGURED">Unconfigured</option><option value="GST">GST (draft only)</option><option value="LAWFUL_NON_GST">Lawful non-GST (draft only)</option></select></Field>
 <div className="product-grid"><Field label="Effective from (proposed)" id="effectiveFrom" error={error}><input id="effectiveFrom" type="date" className="admin-input" value={draft.effectiveFrom} disabled={locked} onChange={e=>update({effectiveFrom:e.target.value})}/></Field><Field label="Effective to (exclusive, optional)" id="effectiveTo" error={error}><input id="effectiveTo" type="date" className="admin-input" value={draft.effectiveTo} disabled={locked} onChange={e=>update({effectiveTo:e.target.value})}/></Field></div>
 {draft.classification==='GST'&&<><div className="product-grid">{bpsFields.map(({key,label})=><Field key={key} label={label+' (%)'} id={key} error={error}><input className="admin-input" id={key} inputMode="decimal" maxLength={6} placeholder="Not configured" value={draft.rates[key]} disabled={locked} onChange={e=>update({rates:{...draft.rates,[key]:e.target.value}})}/></Field>)}</div><Field label="Proposed tax basis" id="basis" error={error}><select id="basis" className="admin-select" disabled={locked} value={draft.basis} onChange={e=>update({basis:e.target.value as DraftInput['basis']})}><option value="">Not configured</option><option value="INCLUSIVE">Inclusive</option><option value="EXCLUSIVE">Exclusive</option></select></Field></>}
 <ReadField label="Rounding strategy" value="No verified strategy available"/><ReadField label="Legal basis" value="Verification required"/><ReadField label="Approved evidence" value="Verification required"/>
 <p className="workspace-note">Tax setup incomplete. A verified legal basis, applicable rates and approved calculation strategy are required before activation. An unverified non-GST draft is not an exemption.</p>
 </form><Alert value={error}/>{stale&&<button type="button" className="secondary-button" onClick={onRefresh}>Refresh tax class</button>}<UnknownActions mutation={m}/></main>
 <Footer><button className="secondary-button" disabled={m.locked} onClick={back}>Cancel</button><button className="primary-button" form="tax-form" type="submit" disabled={locked}><LoadingLabel active={m.state==='pending'}>Save draft</LoadingLabel></button></Footer></>;
}
function TaxDetail({props,id,edit}:{props:Props;id:string;edit:boolean}){
 const {me,onNavigate,onUnauthorized}=props,back=()=>onNavigate(root),[prepare,setPrepare]=useState(false);
 const data=useLoad(()=>pricingApi.tax(id),id+'|'+me.policyVersion,onUnauthorized);
 if(data.busy)return <main className="workspace-content"><Busy/></main>;
 if(data.error)return <main className="workspace-content"><Title title="Tax class" back={back}/><Retry error={data.error} reload={data.reload}/></main>;
 if(!data.data)return <Unavailable onBack={back}/>;
 const row=data.data,d=row.draft,manage=!row.active&&allowed(me,row.allowedActions,R.taxManage);
 if(edit&&row.active)return <main className="workspace-content product-content"><Title title={row.name} back={back}/><p role="alert" className="workspace-note">This verified tax policy is protected. Ask an authorized administrator to review a replacement revision.</p></main>;
 if(edit)return <TaxEditor key={row.version} props={props} row={row} onRefresh={data.reload}/>;
 return <main className="workspace-content product-content"><Title title={row.name} subtitle="Tax classification" back={back} action={manage&&<button className="primary-button" onClick={()=>onNavigate(root+'/'+id+'/edit')}>Edit draft</button>}/><section className="workspace-card admin-form product-form"><ReadField label="Tax policy" value={row.active?'Verified revision':'Not configured'}/><ReadField label="Activation" value={row.active?'Protected — effective dates apply':'Unavailable — legal verification required'}/>
 {d?<><ReadField label={row.active?'Classification':'Proposed classification'} value={classificationName(d.classification,row.active)}/><ReadField label={row.active?'Policy revision':'Draft revision'} value={d.revision}/><div className="product-grid"><ReadField label={row.active?'Effective from':'Proposed effective from'} value={d.effectiveFrom??'Not configured'}/><ReadField label={row.active?'Effective to':'Proposed effective to'} value={d.effectiveTo??'Not configured'}/></div>{d.classification==='GST'&&<><div className="product-grid">{bpsFields.map(({key,label})=><ReadField key={key} label={label} value={d[key]===null?'Not configured':minorToInput(String(d[key]))+'%'}/>)}</div><ReadField label={row.active?'Tax basis':'Proposed basis'} value={d.basis==='INCLUSIVE'?'Inclusive':d.basis==='EXCLUSIVE'?'Exclusive':'Not configured'}/></>}</>:<p>No draft policy saved.</p>}
 <p role="status" className="workspace-note">{row.active?'This is a protected verified revision. Purchases and billing also check effective dates, applicable location registration and their own verified rules.':'Tax setup incomplete. The saved draft cannot be used for billing or treated as a lawful exemption.'}</p>{canPrepareTaxPacket(me,row)&&!prepare&&<button type="button" className="secondary-button" onClick={()=>setPrepare(true)}>Prepare tax review packet</button>}</section>{prepare&&canPrepareTaxPacket(me,row)&&<TaxReviewPacket key={row.id+'|'+row.version+'|'+me.policyVersion} props={props} row={row} onClose={()=>setPrepare(false)}/>}</main>;
}
function TaxDirectory(props:Props){
 const {me,onNavigate,onUnauthorized}=props,[search,setSearch]=useViewPreference('tax:search',()=>''),[q,setQ]=useViewPreference('tax:query',()=>''),pages=useCursor(),data=useLoad(()=>pricingApi.taxes({search:q,cursor:pages.cursor,limit:25}),q+'|'+(pages.cursor??'')+'|'+me.policyVersion,onUnauthorized),rows=data.data?.items??[];
 useActiveReadRefresh(!data.busy,data.reload);
 return <main className="workspace-content product-content"><Title title="Tax settings" subtitle="Manage tax classifications and view protected verified policies." action={can(me,R.taxManage)&&<button className="primary-button" onClick={()=>onNavigate(root+'/new')}>Create tax class</button>}/><form className="admin-search product-search" onSubmit={e=>{e.preventDefault();setQ(search.trim());pages.reset();data.reload();}}><input className="admin-input" aria-label="Search tax classes" placeholder="Search by name" maxLength={120} value={search} onChange={e=>setSearch(e.target.value)}/><button className="secondary-button" type="submit">Search</button><button className="secondary-button" type="button" onClick={()=>{setSearch('');setQ('');pages.reset();data.reload();}}>Clear</button></form>
 {data.busy?<Busy/>:data.error?<Retry error={data.error} reload={data.reload}/>:rows.length?<DirectoryTable label="Tax classes" rows={rows} columns={[{key:'name',label:'Tax class',primary:true,render:r=>r.name},{key:'classification',label:'Tax policy',render:r=>r.active?classificationName(r.classification,true)+' · Verified':'Not configured'},{key:'actions',label:'Actions',render:r=><button className="text-button" onClick={()=>onNavigate(root+'/'+r.id)}>Open</button>}]}><Pager count={rows.length} previous={pages.previous} next={!!data.data?.nextCursor} busy={data.busy} onPrevious={pages.back} onNext={()=>data.data?.nextCursor&&pages.next(data.data.nextCursor)}/></DirectoryTable>:<><Empty message="No tax classes found"/>{pages.previous&&<button className="secondary-button" onClick={pages.back}>Previous page</button>}</>}</main>;
}
export function ProductTaxManagement(props:Props){
 if(!can(props.me,R.taxView))return <Unavailable onBack={()=>props.onNavigate('/home')}/>;
 const parts=props.path.split('/').filter(Boolean);
 if(parts.length===1)return <TaxDirectory {...props}/>;
 if(parts.length===2&&parts[1]==='new')return <TaxEditor props={props} onRefresh={()=>props.onNavigate(root)}/>;
 if((parts.length===2||parts.length===3&&parts[2]==='edit')&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(parts[1]??''))return <TaxDetail props={props} id={parts[1]!} edit={parts.length===3}/>;
 return <Unavailable onBack={()=>props.onNavigate(root)}/>;
}
