import {useEffect,useRef,useState} from 'react';
import type {ProductMasterCreate} from '@beaha/contracts';
import {Alert,Field,UnknownActions,notice,useLogicalMutation,useUnsavedDraft} from '../identity/AdminShared.tsx';
import type {Notice} from '../identity/AdminShared.tsx';
import {LoadingLabel} from '../../shared/Loading.tsx';
import {P,productApi} from './product-api.ts';
import type {MasterKind} from './product-api.ts';
import {confirmedMasterChoice} from './quick-master-selection.ts';
import {can,masterNames} from './ProductShared.tsx';
import type {Choice,Props} from './ProductShared.tsx';

type Draft=Omit<ProductMasterCreate,'requestKey'>;
export function QuickMasterAdd({kind,props,onSelected,onClose}:{kind:MasterKind;props:Props;onSelected:(value:Choice)=>void;onClose:()=>void}){
 const {me,onUnauthorized}=props,label=masterNames[kind].single;
 const [name,setName]=useState(''),[abbreviation,setAbbreviation]=useState(''),[confirmed,setConfirmed]=useState<{id:string;name:string}|null>(null),[reading,setReading]=useState(false),[error,setError]=useState<Notice|null>(null);
 const dialog=useRef<HTMLDialogElement>(null),input=useRef<HTMLInputElement>(null),submitted=useRef(''),live=useRef(true),busy=useRef(false);
 const clearDraft=useUnsavedDraft(!confirmed&&!!(name.trim()||abbreviation.trim()));
 useEffect(()=>{live.current=true;const el=dialog.current;if(el&&!el.open)el.showModal();input.current?.focus({preventScroll:true});return()=>{live.current=false;if(el?.open)el.close();};},[]);
 async function selectSaved(saved:{id:string;name:string}){
  if(busy.current)return;busy.current=true;setReading(true);setError(null);
  try{
   const row=await confirmedMasterChoice(productApi.masters,kind,saved.id,saved.name);
   if(!live.current)return;
   if(row){clearDraft();onSelected(row);return;}
   setError({message:label+' was saved, but is no longer available for selection. Close and search again.'});
  }catch(e){if(live.current){const n=notice(e);setError({message:label+' was saved. Could not refresh the selection. Try again.'});if(n.status===401)onUnauthorized();}}
  finally{busy.current=false;if(live.current)setReading(false);}
 }
 const mutation=useLogicalMutation<Draft>(P.create,p=>{submitted.current=p.name.trim();return productApi.createMaster(kind,p,me.csrfToken);},id=>{
  const saved={id,name:submitted.current};setConfirmed(saved);clearDraft();void selectSaved(saved);
 },onUnauthorized,me.user.id,'master|'+kind+'|new',(key,action,payload)=>{submitted.current=payload.name.trim();return productApi.operation(key,action);});
 const permitted=can(me,P.create),locked=mutation.locked||reading;
 function close(){if(locked)return;if(!confirmed&&(name.trim()||abbreviation.trim())&&!window.confirm('Discard this unsaved '+label.toLowerCase()+'?'))return;clearDraft();onClose();}
 return <dialog ref={dialog} className="product-master-dialog product-quick-dialog" aria-labelledby="quick-master-title" onCancel={e=>{e.preventDefault();close();}}>
  <header className="product-master-dialog-head"><div><h2 id="quick-master-title">Add {label.toLowerCase()}</h2><p>Save and select the new value without leaving your item.</p></div><button type="button" className="secondary-button" aria-label="Close" disabled={locked} onClick={close}>×</button></header><p className="product-quick-info">Your entered item details will be preserved.</p>
  {!permitted?<p role="alert">This action is unavailable with your current access.</p>:confirmed?<><p role="status">{label} saved. {reading?'Refreshing selection…':'Select the saved value or close.'}</p>{!reading&&<button type="button" className="secondary-button" onClick={()=>void selectSaved(confirmed)}>Refresh selection</button>}</>:<form id="product-quick-master-form" className="admin-form product-master-dialog-form" noValidate onSubmit={e=>{e.preventDefault();if(!locked&&permitted&&name.trim()&&(kind!=='unit'||abbreviation.trim()))mutation.submit({name,...(kind==='unit'?{abbreviation}:{})});}}>
   <Field label={label+' name'} id="quick-master-name" error={mutation.error?.field==='name'?{...mutation.error,field:'quick-master-name'}:null}><input ref={input} id="quick-master-name" className="admin-input" value={name} required maxLength={kind==='unit'?80:120} disabled={locked} onChange={e=>{setName(e.target.value);mutation.clearError();}}/></Field>
   {kind==='unit'&&<Field label="Abbreviation" id="quick-master-abbreviation" error={mutation.error?.field==='abbreviation'?{...mutation.error,field:'quick-master-abbreviation'}:null}><input id="quick-master-abbreviation" className="admin-input" value={abbreviation} required maxLength={16} disabled={locked} onChange={e=>{setAbbreviation(e.target.value);mutation.clearError();}}/></Field>}
  </form>}
  <Alert value={error??mutation.error}/><UnknownActions mutation={mutation}/>
  <footer className="product-inline-actions"><button type="button" className="secondary-button" disabled={locked} onClick={close}>{confirmed?'Close — master saved':'Cancel'}</button>{permitted&&!confirmed&&<button form="product-quick-master-form" type="submit" className="primary-button" disabled={locked||!name.trim()||(kind==='unit'&&!abbreviation.trim())}><LoadingLabel active={mutation.state==='pending'}>Save {label.toLowerCase()}</LoadingLabel></button>}</footer>
 </dialog>;
}
