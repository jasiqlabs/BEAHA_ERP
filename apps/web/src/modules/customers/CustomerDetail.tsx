import {useEffect,useState} from 'react';
import {FormPage,FormPanel} from '../../shared/FormLayout.tsx';
import {WorkspaceIcon} from '../../shared/WorkspaceIcon.tsx';
import {CustomerActivity} from './CustomerActivity.tsx';
import type {AuthMe,CustomerDetail as Detail,LocationOption} from '@beaha/contracts';
import {Alert,Busy,Field,Title,UnknownActions,notice,useLogicalMutation,useUnsavedDraft,confirmDraftDiscard} from '../identity/AdminShared.tsx';
import type {Notice} from '../identity/AdminShared.tsx';
import {C,customerApi,validMobile} from './customer-api.ts';
type Props={me:AuthMe;branch:LocationOption;id:string;onNavigate:(path:string)=>void;onUnauthorized:()=>void;onInvoiceHistory?:(customerId:string)=>void;requestedMode?:Mode};
type Mode='edit'|'correct';
type Draft={locationId:string;expectedVersion:string;name?:string;address?:string;mobile?:string};
function can(me:AuthMe,row:Detail,key:string){return me.deliveredActions.includes(key)&&row.allowedActions.includes(key);}
function Editor({me,branch,id,onUnauthorized,row,mode,onCancel,onSaved,onRefresh}:Props&{row:Detail;mode:Mode;onCancel:()=>void;onSaved:()=>void;onRefresh:()=>void}){
 const correct=mode==='correct',action=correct?C.correct:C.edit;
 const [name,setName]=useState(row.name),[address,setAddress]=useState(row.address??''),[mobile,setMobile]=useState(''),[confirm,setConfirm]=useState(false),[local,setLocal]=useState<Notice|null>(null);
 const dirty=correct?!!mobile.trim()||confirm:name!==row.name||address!==(row.address??'');
 const clearDraft=useUnsavedDraft(dirty);
 function leave(work:()=>void){if(confirmDraftDiscard(dirty)){clearDraft();work();}}
 const mutation=useLogicalMutation<Draft>(action,async p=>{
  const {locationId,expectedVersion,requestKey}=p;
  return correct?customerApi.correct(id,{locationId,expectedVersion,requestKey,mobile:p.mobile!},me.csrfToken):customerApi.edit(id,{locationId,expectedVersion,requestKey,...(p.name!==undefined?{name:p.name}:{}),...(p.address!==undefined?{address:p.address}:{})},me.csrfToken);
 },()=>{clearDraft();onSaved();},onUnauthorized,me.user.id,branch.id+'|'+id,async(k,a)=>{
  const result=await customerApi.operation(k,a);if(result.resultRef!==id)throw new Error('Unconfirmed customer reference');return result;
 });
 const error=local??mutation.error,stale=mutation.error?.code==='STALE_RECORD',denied=mutation.error?.status===403||mutation.error?.status===404;
 function submit(){
  if(stale||denied||mutation.locked)return;setLocal(null);mutation.clearError();
  if(correct){if(!validMobile(mobile)){setLocal({field:'mobile',message:'Enter a valid 10-digit Indian mobile number.'});return;}if(!confirm){setLocal({message:'Confirm the mobile correction to continue.'});return;}}
  else if(!name.trim()){setLocal({field:'name',message:'Enter a customer name.'});return;}
  mutation.submit({locationId:branch.id,expectedVersion:row.version,...(correct?{mobile}:{name,address})});
 }
 if(denied)return <section className="workspace-card customer-card"><h2>Customer action unavailable</h2><p role="alert">Your access may have changed. Do not repeat the original change from another branch.</p><button className="secondary-button" onClick={()=>leave(onRefresh)}>Refresh access</button></section>;
 return <FormPage embedded size="compact" className="customer-editor-page"><button type="button" className="text-button customer-back" disabled={mutation.locked} onClick={()=>leave(onCancel)}>← Back</button><FormPanel><div className="customer-form-heading customer-form-title"><span className="customer-state-icon" aria-hidden="true"><WorkspaceIcon name={correct?'shield':'user'}/></span><div><h2>{correct?'Mobile number correction':'Customer information'}</h2><p>{correct?'Verify the corrected number before confirming.':'Update the customer’s name and address.'}</p></div></div><form className="admin-form customer-form centered-form-body" aria-label={correct?'Correct mobile':'Edit customer'} noValidate onSubmit={e=>{e.preventDefault();submit();}}>
 <fieldset disabled={mutation.locked||stale}>
 {correct?<><p>Current mobile: {row.mobileDisplay}</p><Field id="mobile" label="Corrected mobile number *" error={error}><input id="mobile" required placeholder="Enter 10-digit mobile number" type="tel" inputMode="tel" autoComplete="off" className="admin-input" maxLength={40} value={mobile} onChange={e=>{setMobile(e.target.value);setConfirm(false);setLocal(null);mutation.clearError();}}/></Field><p className="workspace-note">Previous invoice and transaction references stay unchanged. Verify the new number before saving.</p><label className="customer-confirm"><input type="checkbox" checked={confirm} onChange={e=>setConfirm(e.target.checked)}/> I confirm this mobile correction.</label></>:<><Field id="name" label="Full name *" error={error}><input id="name" required placeholder="Enter full name" className="admin-input" maxLength={120} value={name} onChange={e=>{setName(e.target.value);setLocal(null);mutation.clearError();}}/></Field><Field id="address" label="Address (optional)" error={error}><textarea id="address" className="admin-textarea" placeholder="House / street, locality, city, state, PIN code" rows={4} maxLength={500} value={address} onChange={e=>{setAddress(e.target.value);setLocal(null);mutation.clearError();}}/></Field><p className="workspace-note">Mobile corrections require separate authorization.</p></>}
 {error&&(!error.field||!['name','address','mobile'].includes(error.field))&&<Alert value={error}/>}
 <div className="admin-actions"><button type="button" className="secondary-button" disabled={mutation.locked} onClick={()=>leave(onCancel)}>Cancel</button><button type="submit" className="primary-button" disabled={mutation.locked||stale||(correct&&!confirm)}>{mutation.state==='pending'?'Saving…':correct?'Correct mobile':'Save changes'}</button></div></fieldset></form>
 {stale&&<section className="workspace-card customer-card"><h2>Customer changed</h2><p>Refresh and review the current details before saving again.</p><button className="secondary-button" onClick={()=>leave(onRefresh)}>Refresh customer</button></section>}
 <UnknownActions mutation={mutation}/></FormPanel></FormPage>;
}
export function CustomerRecord(props:Props){
 const {me,branch,id,onNavigate,onUnauthorized}=props;
 const [rev,setRev]=useState(0),[mode,setMode]=useState<Mode|null>(props.requestedMode??null),[saved,setSaved]=useState(false);
 const [result,setResult]=useState<{key:string;row:Detail|null;error:Notice|null}>({key:'',row:null,error:null});
 const key=JSON.stringify([id,branch.id,me.user.id,me.policyVersion,rev]);
 useEffect(()=>{let live=true;void customerApi.detail(id,branch.id).then(row=>{if(live)setResult({key,row,error:null});}).catch(e=>{if(live){const n=notice(e);setResult({key,row:null,error:n});if(n.status===401)onUnauthorized();}});return()=>{live=false;};},[key]);
 const current=result.key===key?result:null;
 function refresh(){setMode(null);setRev(n=>n+1);}
 if(!current)return <Busy message="Loading customer…"/>;
 if(current.error||!current.row)return <><Title title="Customer details" subtitle={'Working branch: '+branch.name}/><section className="workspace-card customer-card"><h2>Customer unavailable</h2><Alert value={current.error}/><p>No customer details are disclosed.</p><div className="admin-actions"><button className="secondary-button" onClick={refresh}>Refresh access</button><button className="secondary-button" onClick={()=>onNavigate('/customers')}>Back to customers</button></div></section></>;
 const row=current.row,edit=can(me,row,C.edit),correct=can(me,row,C.correct),view=can(me,row,C.view);
 const back=()=>onNavigate('/customers');
 const cancelEdit=()=>{if(props.requestedMode)onNavigate('/customers/'+id);else setMode(null);};
 return <><Title title={mode==='edit'?'Edit customer':mode==='correct'?'Correct mobile':'Customer details'} subtitle={'Working branch: '+branch.name} back={mode?undefined:back}/>
 {saved&&<p role="status" className="workspace-note">Customer change confirmed. Current details refreshed.</p>}
 {mode&&!(mode==='edit'?edit:correct)?<section className="workspace-card customer-card"><h2>Customer action unavailable</h2><p role="alert">You do not have permission to perform this action.</p><button className="secondary-button" onClick={cancelEdit}>Back to customer</button></section>:mode?<Editor key={key+'|'+mode} {...props} row={row} mode={mode} onCancel={cancelEdit} onSaved={()=>{if(props.requestedMode)onNavigate('/customers/'+id);else{setSaved(true);refresh();}}} onRefresh={()=>{if(props.requestedMode)onNavigate('/customers/'+id);else refresh();}}/>: <div className="customer-profile">
 <section className="workspace-card customer-profile-header">
  <div className="customer-profile-identity"><span className="customer-profile-avatar" aria-hidden="true">{row.name.trim().split(/\s+/).slice(0,2).map(part=>part[0]).join('').toUpperCase()}</span><div><span className="customer-muted">Customer profile</span><h2>{row.name}</h2><p>{view||correct?row.mobile??row.mobileDisplay:row.mobileDisplay}</p></div></div>
  <div className="customer-profile-actions">{edit&&<button className="primary-button" onClick={()=>{setSaved(false);setMode('edit');}}>Edit details</button>}{correct&&<button className="secondary-button" onClick={()=>{setSaved(false);setMode('correct');}}>Correct mobile</button>}<button className="secondary-button" onClick={()=>{setSaved(false);refresh();}}><WorkspaceIcon name="refresh"/> Refresh details</button></div>
 </section>
 {view?<CustomerActivity key={key} me={me} branch={branch} customer={row} onNavigate={onNavigate} onUnauthorized={onUnauthorized} onInvoiceHistory={props.onInvoiceHistory?()=>props.onInvoiceHistory?.(id):undefined}><section className="workspace-card customer-profile-info"><div className="customer-section-heading"><WorkspaceIcon name="user"/><div><h2>Customer information</h2><p>Current customer master details</p></div></div><dl className="customer-details"><div><dt>Full name</dt><dd>{row.name}</dd></div><div><dt>Mobile number</dt><dd>{view||correct?row.mobile??row.mobileDisplay:row.mobileDisplay}</dd></div>{(view||edit)&&Object.hasOwn(row,'address')&&<div className="customer-address-detail"><dt>Address</dt><dd>{row.address??'Not provided'}</dd></div>}</dl></section>
 </CustomerActivity>:<section className="workspace-card customer-profile-info"><div className="customer-section-heading"><WorkspaceIcon name="user"/><div><h2>Customer information</h2><p>Current permitted customer details</p></div></div><dl className="customer-details"><div><dt>Full name</dt><dd>{row.name}</dd></div><div><dt>Mobile number</dt><dd>{correct?row.mobile??row.mobileDisplay:row.mobileDisplay}</dd></div>{edit&&Object.hasOwn(row,'address')&&<div className="customer-address-detail"><dt>Address</dt><dd>{row.address??'Not provided'}</dd></div>}</dl></section>}
 </div>}</>;
}
