import {DraftProductImages} from './ProductImagePicker.tsx';
import {Field} from '../identity/AdminShared.tsx';
import {SearchableSelect} from '../../shared/SearchableSelect.tsx';
import {notice} from '../identity/AdminShared.tsx';
import type {ProductTaxSummary} from '@beaha/contracts';
import {pricingApi} from './pricing-api.ts';
import {setupGrants} from './item-setup-plan.ts';
import type {SetupDraft,ImageStage} from './item-setup-plan.ts';
import type {Props} from './ProductShared.tsx';

export function InitialSetupFields({props,index,draft,onChange,disabled,section='all',uploaded,uploading=false,uploadNotice='',uploadProgress,onRetry}:{props:Props;index:number;draft:SetupDraft;onChange:(next:SetupDraft)=>void;disabled:boolean;section?:'all'|'pricing'|'images';uploaded?:ReadonlyMap<File,ImageStage>;uploading?:boolean;uploadNotice?:string;uploadProgress?:{done:number;total:number};onRetry?:()=>void}){
 const g=setupGrants(props.me.deliveredActions);
 const update=(patch:Partial<SetupDraft>)=>onChange({...draft,...patch});
 const id=(field:string)=>'initial-'+index+'-'+field;
 const amount=(key:'purchase'|'sale'|'minimum'|'mrp',label:string)=><Field label={label+' (INR)'} id={id(key)}><input id={id(key)} className="admin-input" inputMode="decimal" maxLength={20} placeholder="Not configured" value={draft[key]} disabled={disabled} onChange={e=>update({[key]:e.target.value})}/></Field>;
 if(section==='pricing'&&!g.sale&&!g.cost||section==='images'&&!g.images||!g.sale&&!g.cost&&!g.images)return null;
 return <div className="product-initial-setup">
 {section!=='images'&&(g.sale||g.cost)&&<><h4>Pricing &amp; tax <small>(optional)</small></h4><div className="product-amount-grid">
 {g.cost&&amount('purchase','Purchase cost')}{g.pair&&amount('sale','Selling price')}{g.pair&&amount('minimum','Minimum price')}{g.sale&&amount('mrp','MRP')}
 {g.sale&&<Field label="Discount applicability" id={id('discount')}><select id={id('discount')} className="admin-select" value={draft.discount} disabled={disabled} onChange={e=>update({discount:e.target.value as SetupDraft['discount']})}><option value="">Not configured</option><option value="true">Applicable</option><option value="false">Not applicable</option></select></Field>}
 {g.tax&&<SearchableSelect<ProductTaxSummary> id={id('tax')} label="Tax classification" value={draft.tax?.id??''} selectedLabel={draft.tax?.name} placeholder="Choose tax class" clearLabel="No classification" disabled={disabled} load={(search,cursor)=>pricingApi.taxes({search,cursor,limit:25})} optionLabel={r=>r.name+(r.active?' · Protected revision':' · Not configured')} onChange={(_,r)=>update({tax:r?{id:r.id,name:r.name}:null})} errorMessage={e=>notice(e).message} onError={e=>{if(notice(e).status===401)props.onUnauthorized();}}/>}
 </div>{g.sale&&!g.pair&&<p className="workspace-note">Selling and minimum prices require both edit permissions for a new item.</p>}<p className="workspace-note">Blank prices are not configured. Verified retail tax is GST-inclusive; discounts must respect the minimum price. Unverified tax blocks affected billing.</p></>}
 {section!=='pricing'&&g.images&&<DraftProductImages files={draft.files} disabled={disabled} uploaded={uploaded} uploading={uploading} uploadNotice={uploadNotice} uploadProgress={uploadProgress} onRetry={onRetry} onChange={files=>update({files})}/>} 
 </div>;
}
