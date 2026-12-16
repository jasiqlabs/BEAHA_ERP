import {useState} from 'react';
import type {ProductTaxView} from '@beaha/contracts';
import {Alert,Busy,Field,ReadField} from '../identity/AdminShared.tsx';
import type {Notice} from '../identity/AdminShared.tsx';
import {FormInputFault,formInputMessage} from '../../shared/api.ts';
import {L,locationApi} from '../locations/location-api.ts';
import {can,useLoad,Retry} from './ProductShared.tsx';
import type {Props} from './ProductShared.tsx';
import {R} from './pricing-api.ts';
import {buildTaxReviewPacket,readyTaxDraft,emptyProposal,retailStrategies,scopeOptions,supplyOptions,basisOptions,discountOptions,grossOptions,taxOptions} from './tax-review-packet.ts';
import type {PurchaseProposal} from './tax-review-packet.ts';

export function canPrepareTaxPacket(me:Props['me'],row:ProductTaxView){
 return can(me,R.taxView)&&can(me,R.taxManage)&&(!row.active||[L.context,L.view,L.registrationView].every(a=>can(me,a)));
}
export function TaxReviewPacket({props,row,onClose}:{props:Props;row:ProductTaxView;onClose:()=>void}){
 const {me,onUnauthorized}=props,locationPermit=[L.context,L.view,L.registrationView].every(a=>can(me,a));
 const [includeRule,setIncludeRule]=useState(row.active),[strategy,setStrategy]=useState(''),[locationId,setLocationId]=useState(''),[rule,setRule]=useState<PurchaseProposal>({...emptyProposal}),[error,setError]=useState<Notice|null>(null),[downloaded,setDownloaded]=useState(false);
 const wantsRule=includeRule&&locationPermit,gst=row.draft?.classification==='GST';
 const locations=useLoad(()=>wantsRule?locationApi.context():Promise.resolve(null),me.policyVersion+'|'+wantsRule,onUnauthorized);
 const context=locations.data?.policyVersion===me.policyVersion?locations.data:null;
 const options=context?[...context.branches,...context.warehouses]:[];
 const chosen=options.find(l=>l.id===locationId);
 const receiving=useLoad(async()=>{
  if(!chosen||!wantsRule)return null;
  const location=await locationApi.detail(chosen.id);
  if(location.id!==chosen.id||!location.active||location.registrationId===undefined)throw new FormInputFault('The authorized receiving location is no longer available.');
  const registration=location.registrationId?await locationApi.registration(location.registrationId):null;
  if(registration&&(!registration.active||registration.id!==location.registrationId))throw new FormInputFault('Review the active linked registration.');
  return {location,registration};
 },[me.policyVersion,wantsRule,chosen?.id??''].join('|'),onUnauthorized);
 const clear=()=>{setError(null);setDownloaded(false);};
 const update=(k:keyof PurchaseProposal,value:string)=>{setRule(x=>({...x,[k]:value}));clear();};
 const choose=(k:keyof PurchaseProposal,label:string,items:readonly {key:string;label:string}[])=>(
  <Field label={label} id={'tax-packet-'+k}><select id={'tax-packet-'+k} className="admin-select" value={rule[k]} required onChange={e=>update(k,e.target.value)}><option value="">Select an approved option</option>{items.map(x=><option key={x.key} value={x.key}>{x.label}</option>)}</select></Field>
 );
 const input=(k:keyof PurchaseProposal,label:string,type='text',maxLength=120)=>(
  <Field label={label} id={'tax-packet-'+k}><input id={'tax-packet-'+k} className="admin-input" type={type} value={rule[k]} maxLength={type==='text'?maxLength:undefined} inputMode={maxLength===2?'numeric':undefined} onChange={e=>update(k,e.target.value)}/></Field>
 );
 function submit(){
  clear();
  try{
   if(!canPrepareTaxPacket(me,row)||!readyTaxDraft(row)||row.active&&!wantsRule)throw new FormInputFault('Review the current tax configuration and your permissions.');
   if(wantsRule&&(!chosen||receiving.busy||receiving.error||!receiving.data||receiving.data.location.id!==chosen.id))throw new FormInputFault('Select and verify the receiving location before preparing the review packet.');
   const packet=buildTaxReviewPacket(row,crypto.randomUUID(),strategy,wantsRule?rule:null,wantsRule?receiving.data!.location:null,wantsRule?receiving.data!.registration:null);
   const file=new Blob([JSON.stringify(packet,null,2)+'\n'],{type:'application/json'});
   const url=URL.createObjectURL(file),anchor=document.createElement('a');
   try{anchor.href=url;anchor.download='beaha-tax-review-packet.json';anchor.style.display='none';document.body.appendChild(anchor);anchor.click();}
   finally{anchor.remove();window.setTimeout(()=>URL.revokeObjectURL(url),1000);}
   setDownloaded(true);
  }catch(e){setError({message:formInputMessage(e,'The review packet could not be prepared. Review the entered details.')});}
 }
 if(!canPrepareTaxPacket(me,row))return null;
 return <section className="workspace-card admin-form product-form">
  <h2>Prepare tax review packet</h2>
  <p className="workspace-note">Prepare proposed rules for the authorized tax reviewer. This does not verify statutory facts, activate a policy, or post stock or payments. Keep the downloaded technical packet private.</p>
  {!readyTaxDraft(row)?<p role="status">Save a complete GST-inclusive or lawful non-GST draft with the applicable effective dates and rates first.</p>:<form onSubmit={e=>{e.preventDefault();submit();}}>
   {!row.active&&<Field label="Proposed retail calculation strategy" id="tax-packet-retail"><select id="tax-packet-retail" className="admin-select" value={strategy} required onChange={e=>{setStrategy(e.target.value);clear();}}><option value="">Select only after review</option>{retailStrategies.map(x=><option key={x.key} value={x.key}>{x.label}</option>)}</select></Field>}
   {row.active?<p className="workspace-note">The existing protected policy is unchanged. Prepare a purchase applicability rule only.</p>:<label className="admin-field"><span><input type="checkbox" checked={wantsRule} disabled={!locationPermit} onChange={e=>{setIncludeRule(e.target.checked);setLocationId('');clear();}}/> Include a proposed purchase applicability rule</span></label>}
   {!locationPermit&&<p className="workspace-note">Preparing purchase applicability also requires access to locations and legal registrations.</p>}
   {wantsRule&&<>
    <h3>Purchase applicability</h3>
    {locations.busy?<Busy message="Loading authorized locations…"/>:locations.error?<Retry error={locations.error} reload={locations.reload}/>:!context?<p role="status">Location permissions changed. Refresh this page before continuing.</p>:<Field label="Receiving branch or warehouse" id="tax-packet-location"><select id="tax-packet-location" className="admin-select" required value={chosen?.id??''} onChange={e=>{setLocationId(e.target.value);clear();}}><option value="">Select authorized location</option>{options.map(l=><option key={l.id} value={l.id}>{l.name} · {l.type==='BRANCH'?'Branch':'Warehouse'}</option>)}</select></Field>}
    {chosen&&(receiving.busy?<Busy message="Checking linked registration…"/>:receiving.error?<Retry error={receiving.error} reload={receiving.reload}/>:receiving.data?<ReadField label="Linked legal registration" value={receiving.data.registration?receiving.data.registration.legalName+' · State '+receiving.data.registration.stateCode:'Not linked'}/>:null)}
    <div className="product-grid">
     {choose('scopeKind','Legal scope',gst?scopeOptions.filter(x=>x.key==='REGISTRATION'):scopeOptions)}
     {choose('supplyMode','Supply mode',gst?supplyOptions.filter(x=>x.key!=='LAWFUL_NON_GST'):supplyOptions.filter(x=>x.key==='LAWFUL_NON_GST'))}
     {input('supplierStateCode','Supplier GST state code','text',2)}
     {input('placeOfSupplyCode','Place of supply code','text',2)}
     {input('placeOfSupplyLabel','Place of supply name')}
     {choose('basis','Purchase tax basis',basisOptions)}
     {choose('discountTreatment','Purchase discount treatment',discountOptions)}
     {choose('grossRounding','Gross amount rounding',grossOptions)}
     {choose('taxRounding','Tax component rounding',taxOptions)}
     {input('validFrom','Effective from','date')}
     {input('validTo','Effective to (exclusive, optional)','date')}
    </div>
    <p className="workspace-note">A matching registration, supplier state, place and effective period must be verified. The operator must also check whether a prior applicability rule exists; this packet does not retire or replace one.</p>
   </>}
   <p className="workspace-note">The protected operator must add the actual reviewed evidence, legal basis and exact database target, preview without posting, and explicitly apply the approved digest. Missing evidence cannot be treated as approval.</p>
   <Alert value={error}/>
   {downloaded&&<p role="status" className="product-confirmed">Review packet prepared. No tax policy was activated.</p>}
   <div className="admin-actions"><button type="submit" className="primary-button" disabled={wantsRule&&(locations.busy||receiving.busy||!chosen||!receiving.data||!!receiving.error)}>Download review packet</button><button type="button" className="secondary-button" onClick={onClose}>Close</button></div>
  </form>}
  {!readyTaxDraft(row)&&<button type="button" className="secondary-button" onClick={onClose}>Close</button>}
 </section>;
}
