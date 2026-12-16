import {useState} from 'react';
import {Field} from '../identity/AdminShared.tsx';
import {SearchableSelect} from '../../shared/SearchableSelect.tsx';
import {notice} from '../identity/AdminShared.tsx';
import type {ProductTaxSummary} from '@beaha/contracts';
import {pricingApi} from './pricing-api.ts';
import {validProductImage} from './product-api.ts';
import {setupGrants} from './item-setup-plan.ts';
import type {SetupDraft} from './item-setup-plan.ts';
import type {Props} from './ProductShared.tsx';

export function InitialSetupFields({props,index,draft,onChange,disabled}:{props:Props;index:number;draft:SetupDraft;onChange:(next:SetupDraft)=>void;disabled:boolean}){
 const g=setupGrants(props.me.deliveredActions),[fileError,setFileError]=useState('');
 const update=(patch:Partial<SetupDraft>)=>onChange({...draft,...patch});
 const id=(field:string)=>'initial-'+index+'-'+field;
 const amount=(key:'purchase'|'sale'|'minimum'|'mrp',label:string)=><Field label={label+' (INR)'} id={id(key)}><input id={id(key)} className="admin-input" inputMode="decimal" maxLength={20} placeholder="Not configured" value={draft[key]} disabled={disabled} onChange={e=>update({[key]:e.target.value})}/></Field>;
 if(!g.sale&&!g.cost&&!g.images)return null;
 return <div className="product-initial-setup">
 {(g.sale||g.cost)&&<><h4>Pricing &amp; tax <small>(optional)</small></h4><div className="product-amount-grid">
 {g.cost&&amount('purchase','Purchase cost')}{g.pair&&amount('sale','Selling price')}{g.pair&&amount('minimum','Minimum price')}{g.sale&&amount('mrp','MRP')}
 {g.sale&&<Field label="Discount applicability" id={id('discount')}><select id={id('discount')} className="admin-select" value={draft.discount} disabled={disabled} onChange={e=>update({discount:e.target.value as SetupDraft['discount']})}><option value="">Not configured</option><option value="true">Applicable</option><option value="false">Not applicable</option></select></Field>}
 {g.tax&&<SearchableSelect<ProductTaxSummary> id={id('tax')} label="Tax classification" value={draft.tax?.id??''} selectedLabel={draft.tax?.name} placeholder="Choose tax class" clearLabel="No classification" disabled={disabled} load={(search,cursor)=>pricingApi.taxes({search,cursor,limit:25})} optionLabel={r=>r.name+(r.active?' · Protected revision':' · Not configured')} onChange={(_,r)=>update({tax:r?{id:r.id,name:r.name}:null})} errorMessage={e=>notice(e).message} onError={e=>{if(notice(e).status===401)props.onUnauthorized();}}/>}
 </div>{g.sale&&!g.pair&&<p className="workspace-note">Selling and minimum prices require both edit permissions for a new item.</p>}<p className="workspace-note">Blank amounts remain unconfigured. Tax policy is checked by the existing billing rules.</p></>}
 {g.images&&<><h4>Images <small>(optional)</small></h4><label className="admin-field"><span>Select private images (JPEG or PNG, up to 6)</span><input type="file" accept="image/jpeg,image/png" multiple disabled={disabled||draft.files.length>=6} onChange={e=>{const files=Array.from(e.target.files??[]);e.target.value='';if(files.some(f=>!validProductImage(f))||files.length+draft.files.length>6){setFileError('Select up to six JPEG or PNG images, 5 MB each.');return;}setFileError('');update({files:[...draft.files,...files]});}}/></label>{fileError&&<p role="alert" className="workspace-note">{fileError}</p>}{draft.files.map((file,i)=><div className="product-tag" key={i}><span>{file.name}</span><button type="button" className="text-button" disabled={disabled} onClick={()=>update({files:draft.files.filter((_,j)=>i!==j)})}>Remove</button></div>)}<p className="workspace-note">Images are uploaded and linked only after item creation is confirmed.</p></>}
 </div>;
}
