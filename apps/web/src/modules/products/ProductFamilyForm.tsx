import {FormInputFault,formInputMessage} from '../../shared/api.ts';
import {useState,useRef,useLayoutEffect} from 'react';
import type {ProductFamilyCreate,ProductFamilyPatch,ProductFamilyDetail} from '@beaha/contracts';
import {Alert,Field,Footer,Title,UnknownActions,useLogicalMutation,useUnsavedDraft} from '../identity/AdminShared.tsx';
import type {Notice} from '../identity/AdminShared.tsx';
import {LoadingLabel} from '../../shared/Loading.tsx';
import {P,productApi} from './product-api.ts';
import {allowed,can,MasterPicker,Unavailable} from './ProductShared.tsx';
import type {Choice,Props} from './ProductShared.tsx';
import {QuickMasterAdd} from './QuickMasterAdd.tsx';
import type {MasterKind} from './product-api.ts';
import {InitialSetupFields} from './InitialSetupFields.tsx';
import {blankSetup,prepareInitialSetup,hasSetup} from './item-setup-plan.ts';
import type {SetupDraft,InitialSetup} from './item-setup-plan.ts';
import {SkuFields,blankSku,skuPayload} from './ProductSkuFields.tsx';
type UnitDraft={unit:Choice;numerator:string;denominator:string};
const choice=(id:string|null,name:string|null):Choice|null=>id&&name?{id,name}:null;
type Payload=Omit<ProductFamilyCreate,'requestKey'>|Omit<ProductFamilyPatch,'requestKey'>;
function validateRatio(value:string){return /^[1-9][0-9]{0,18}$/.test(value)&&BigInt(value)<=9223372036854775807n;}
export function FamilyForm({props,row,onDone,onCancel,onRefresh,embedded=false,completing=false}:{props:Props;row?:ProductFamilyDetail;embedded?:boolean;completing?:boolean;onDone:(id:string,setup?:InitialSetup)=>void;onCancel:()=>void;onRefresh:()=>void}){
 const {me,onUnauthorized}=props,Frame=embedded?'section':'main',Actions=embedded?InlineActions:Footer;
 const [name,setName]=useState(row?.name??''),[kind,setKind]=useState<'GOODS'|'SERVICE'>(row?.kind??'GOODS'),[brand,setBrand]=useState(choice(row?.brandId??null,row?.brandName??null)),[group,setGroup]=useState(choice(row?.groupId??null,row?.groupName??null)),[category,setCategory]=useState(choice(row?.categoryId??null,row?.categoryName??null)),[tags,setTags]=useState<Choice[]>(row?.tags??[]),[base,setBase]=useState<Choice|null>(()=>row?{id:row.baseUnitId,name:row.baseUnitName,active:row.unitMappings.find(u=>u.unitId===row.baseUnitId)?.active}:null),[serialized,setSerialized]=useState(row?.serialized??false),[hsn,setHsn]=useState(row?.hsn??''),[description,setDescription]=useState(row?.description??''),[units,setUnits]=useState<UnitDraft[]>(()=>row?.unitMappings.filter(u=>u.unitId!==row.baseUnitId).map(u=>({unit:{id:u.unitId,name:u.unitName,active:u.active},numerator:u.numerator,denominator:u.denominator}))??[]),[newUnit,setNewUnit]=useState<Choice|null>(null),[skus,setSkus]=useState([blankSku()]),[setup,setSetup]=useState<SetupDraft[]>([blankSetup()]),[variantKeys,setVariantKeys]=useState([0]),[quick,setQuick]=useState<{kind:MasterKind;target:'brand'|'group'|'category'|'tag'|'base'|'alternate'}|null>(null),[local,setLocal]=useState<Notice|null>(null);
 const submittedSetup=useRef<InitialSetup|undefined>(undefined),variantSequence=useRef(1);
 const quickTrigger=useRef<HTMLButtonElement|null>(null),restoreFocus=useRef(false);
 useLayoutEffect(()=>{if(!quick&&restoreFocus.current){restoreFocus.current=false;quickTrigger.current?.focus({preventScroll:true});quickTrigger.current?.scrollIntoView({block:'nearest'});}},[quick]);
 const action=row?P.edit:P.create,permitted=row?allowed(me,row.allowedActions,P.edit):can(me,P.create);
 const productDraft=JSON.stringify([name,kind,brand?.id,group?.id,category?.id,tags,base?.id,serialized,hsn,description,units,newUnit?.id,skus,setup.map(x=>({...x,files:x.files.map(f=>[f.name,f.size,f.type,f.lastModified])}))]),productDraftInitial=useRef(productDraft);
 const clearDraft=useUnsavedDraft(!completing&&productDraft!==productDraftInitial.current);
 const m=useLogicalMutation<Payload>(action,p=>row?productApi.patchFamily(row.id,p as ProductFamilyPatch,me.csrfToken):productApi.createFamily(p as ProductFamilyCreate,me.csrfToken),ref=>{clearDraft();onDone(ref,submittedSetup.current);},onUnauthorized,me.user.id,'family|'+(row?.id??'new'),productApi.operation);
 const stale=m.error?.code==='STALE_RECORD',error=local??m.error,locked=completing||m.locked||stale||quick!==null;
 const addButton=(kind:MasterKind,target:'brand'|'group'|'category'|'tag'|'base'|'alternate',label:string,disabled=false)=>can(me,P.create)&&<button type="button" className="text-button product-quick-trigger" disabled={locked||disabled} onClick={e=>{quickTrigger.current=e.currentTarget;restoreFocus.current=true;setQuick({kind,target});}} aria-label={"Add "+label} title={"Add "+label}>+</button>;
 function applyQuick(value:Choice){if(!quick)return;switch(quick.target){case 'brand':setBrand(value);break;case 'group':setGroup(value);break;case 'category':setCategory(value);break;case 'tag':setTags(old=>old.some(t=>t.id===value.id)?old:[...old,value]);break;case 'base':baseChange(value);break;case 'alternate':setNewUnit(value);break;}clear();setQuick(null);}
 const clear=()=>{setLocal(null);if(!stale)m.clearError();};
 function baseChange(next:Choice|null){if(next?.id!==base?.id){setUnits([]);setNewUnit(null);}setBase(next);clear();}
 function build():Payload{
  if(!name.trim())throw new FormInputFault('Enter the product name.');
  if(!base)throw new FormInputFault('Choose the base unit.');
  if(kind==='SERVICE'&&serialized)throw new FormInputFault('Services do not use physical serial stock.');
  if(units.some(u=>!validateRatio(u.numerator)||!validateRatio(u.denominator)))throw new FormInputFault('Enter positive whole-number unit ratios.');
  const data={name:name.trim(),kind,brandId:brand?.id??null,groupId:group?.id??null,categoryId:category?.id??null,baseUnitId:base.id,serialized,hsn:hsn.trim()||null,description:description.trim()||null,tagIds:tags.map(t=>t.id),unitMappings:[{unitId:base.id,numerator:'1',denominator:'1'},...units.map(u=>({unitId:u.unit.id,numerator:u.numerator,denominator:u.denominator}))]};
  if(row)return {...data,expectedVersion:row.version};
  const drafts=skus.map(skuPayload);
  if(!drafts.length)throw new FormInputFault('Add at least one sellable item.');
  return {...data,skus:drafts};
 }
 function save(){clear();try{const payload=build();if(!row){const plans=skus.map((s,i)=>prepareInitialSetup(skuPayload(s),setup[i]??blankSetup(),me.deliveredActions));submittedSetup.current=plans.some(hasSetup)?{actor:me.user.id,policyVersion:me.policyVersion,plans}:undefined;}m.submit(payload);}catch(e){setLocal({message:formInputMessage(e,'Review the product details.')});}}
 if(!permitted)return <Unavailable onBack={onCancel}/>;
 return <><Frame className={embedded?"product-inline-section":"workspace-content product-content"}>{embedded?<h2>Item details</h2>:<Title title={row?'Edit item':'Add item'} subtitle={row?"Update shared item details.":"Enter item details and optional pricing, tax and images. Stock is recorded separately."} back={completing||m.locked||quick!==null?undefined:onCancel}/>}
 {quick&&<QuickMasterAdd key={quick.target} kind={quick.kind} props={props} onSelected={applyQuick} onClose={()=>setQuick(null)}/>}
 <form id="product-family-form" className="product-item-form" noValidate onSubmit={e=>{e.preventDefault();if(!locked)save();}}>
 <fieldset disabled={locked} className={"product-item-fieldset"+(!row&&skus.length===1?" product-single-layout":"")}>
 <section className="workspace-card admin-form product-section product-basic-section"><h2>Basic information</h2><div className="product-grid">
 <Field label="Item name" id="name" error={error}><input className="admin-input" id="name" required maxLength={160} value={name} disabled={locked} onChange={e=>{setName(e.target.value);clear();}}/></Field>
 <Field label="Item type" id="kind" error={error}><select className="admin-select" id="kind" value={kind} disabled={locked} onChange={e=>{const k=e.target.value==='SERVICE'?'SERVICE':'GOODS';setKind(k);if(k==='SERVICE')setSerialized(false);clear();}}><option value="GOODS">Goods</option><option value="SERVICE">Service</option></select></Field>
 </div><div className="product-grid">{([{kind:'brand',label:'Brand',value:brand,set:setBrand},{kind:'group',label:'Group',value:group,set:setGroup},{kind:'category',label:'Category',value:category,set:setCategory}] as const).map(c=><div key={c.kind} className="product-quick-field"><MasterPicker kind={c.kind} label={c.label} id={c.kind+'Id'} selected={c.value} onSelect={v=>{c.set(v);clear();}} onUnauthorized={onUnauthorized} optional disabled={locked} error={error}/>{addButton(c.kind,c.kind,c.label.toLowerCase())}</div>)}<Field label="HSN (optional)" id="hsn" error={error}><input className="admin-input" id="hsn" maxLength={16} value={hsn} disabled={locked} onChange={e=>{setHsn(e.target.value);clear();}}/></Field></div>
 {tags.map(t=><div className="product-tag" key={t.id}><span>{t.name}{t.active===false?' · Inactive':''}</span><button className="text-button" type="button" disabled={locked} onClick={()=>{setTags(old=>old.filter(x=>x.id!==t.id));clear();}}>Remove</button></div>)}
 <div className="product-quick-field"><MasterPicker kind="tag" label="Tags" id="tagIds" selected={null} onSelect={v=>{if(v&&!tags.some(t=>t.id===v.id))setTags(old=>[...old,v]);clear();}} onUnauthorized={onUnauthorized} disabled={locked} error={error}/>{addButton("tag","tag","tag")}</div>
 </section>
 <section className="workspace-card admin-form product-section product-unit-section"><h2>Inventory &amp; units</h2><p className="workspace-note">Changing the base unit clears alternate conversions.</p><div className="product-grid"><div className="product-quick-field"><MasterPicker kind="unit" label="Base unit" id="baseUnitId" selected={base} onSelect={baseChange} onUnauthorized={onUnauthorized} disabled={locked} error={error}/>{addButton("unit","base","unit")}</div>
 <Field label="Serial / IMEI tracking" id="serialized" error={error}><select className="admin-select" id="serialized" disabled={locked||kind==='SERVICE'} value={String(serialized)} onChange={e=>{setSerialized(e.target.value==='true');clear();}}><option value="false">{kind==='SERVICE'?'Not applicable':'No'}</option><option value="true">Yes</option></select></Field></div>{kind==='SERVICE'&&<p className="workspace-note">Services do not use physical serial stock.</p>}
 </section><section className="workspace-card admin-form product-section product-extra-section"><h2>Additional details</h2>
 
 <Field label="Description (optional)" id="description" error={error}><textarea className="admin-input" id="description" maxLength={10000} rows={4} value={description} disabled={locked} onChange={e=>{setDescription(e.target.value);clear();}}/></Field>
 <details className="product-advanced" open={units.length>0||undefined}><summary>Alternate units &amp; conversions</summary><p className="workspace-note">{base?base.name+' has base ratio 1 / 1.':'Choose the base unit first.'} Changing the base unit resets alternate conversions for review.</p>
 {units.map((u,j)=><section className="product-conversion" key={u.unit.id}><strong>{u.unit.name}</strong><div className="product-grid">{(['numerator','denominator'] as const).map(k=><Field key={k} label={k==='numerator'?'Numerator':'Denominator'} id={k+'-'+j}><input className="admin-input" id={k+'-'+j} inputMode="numeric" pattern="[1-9][0-9]*" maxLength={19} required value={u[k]} disabled={locked} onChange={e=>{setUnits(old=>old.map((x,n)=>n===j?{...x,[k]:e.target.value}:x));clear();}}/></Field>)}</div><button type="button" className="text-button" disabled={locked} onClick={()=>setUnits(old=>old.filter((_,n)=>n!==j))}>Remove conversion</button></section>)}
 <div className="product-quick-field"><MasterPicker kind="unit" label="Alternate unit" id="alternate-unit" selected={newUnit} onSelect={setNewUnit} onUnauthorized={onUnauthorized} disabled={locked||!base}/>{addButton("unit","alternate","unit",!base)}</div>
 <button type="button" className="secondary-button" disabled={locked||!newUnit||newUnit.id===base?.id||units.some(u=>u.unit.id===newUnit?.id)} onClick={()=>{if(newUnit){setUnits(old=>[...old,{unit:newUnit,numerator:'1',denominator:'1'}]);setNewUnit(null);clear();}}}>Add conversion</button>
 </details></section>
 {!row&&<section className="workspace-card admin-form product-section product-variants"><h2>{skus.length===1?"Item identification & pricing":"Item variants & pricing"}</h2>{skus.map((s,j)=><section key={variantKeys[j]} className="product-conversion">{skus.length>1&&<h3>Variant {j+1}</h3>}<SkuFields index={j} draft={s} onChange={x=>{setSkus(old=>old.map((a,n)=>j===n?x:a));clear();}} disabled={locked} error={error}/><InitialSetupFields props={props} index={j} draft={setup[j]??blankSetup()} disabled={locked} onChange={value=>{setSetup(old=>old.map((x,i)=>i===j?value:x));clear();}}/>{skus.length>1&&<button type="button" className="text-button" disabled={locked} onClick={()=>{setSkus(old=>old.filter((_,n)=>n!==j));setSetup(old=>old.filter((_,n)=>n!==j));setVariantKeys(old=>old.filter((_,n)=>n!==j));clear();}}>Remove item</button>}</section>)}<button type="button" className="secondary-button" disabled={locked} onClick={()=>{const key=variantSequence.current++;setSkus(old=>[...old,blankSku()]);setSetup(old=>[...old,blankSetup()]);setVariantKeys(old=>[...old,key]);clear();}}>+ Add variant</button></section>}
 <div className="product-save-note"><Alert value={error}/><p className="workspace-note">{row?'Saving updates shared item details only. Existing variants, prices and stock are unchanged.':'Stock is recorded separately.'}</p></div>
 </fieldset>
 </form>{stale&&<button className="secondary-button" onClick={onRefresh}>Refresh product before retrying</button>}<UnknownActions mutation={m}/></Frame>
 <Actions><button type="button" className="secondary-button" disabled={completing||m.locked||quick!==null} onClick={onCancel}>Cancel</button><button form="product-family-form" type="submit" className="primary-button" disabled={locked}><LoadingLabel active={completing||m.state==='pending'}>{row?"Save details":"Save item"}</LoadingLabel></button></Actions></>;
}

function InlineActions({children}:{children:import("react").ReactNode}){return <div className="product-inline-actions">{children}</div>;}
