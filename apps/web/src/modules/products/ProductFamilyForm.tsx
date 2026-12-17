import {FormInputFault,formInputMessage} from '../../shared/api.ts';
import {useState,useRef,useLayoutEffect,useEffect} from 'react';
import type {ProductFamilyCreate,ProductFamilyPatch,ProductFamilyDetail} from '@beaha/contracts';
import {Alert,Field,Footer,Title,UnknownActions,useLogicalMutation,useUnsavedDraft} from '../identity/AdminShared.tsx';
import type {Notice} from '../identity/AdminShared.tsx';
import {RecordActions} from '../identity/RecordActions.tsx';
import {DirectoryTable,StatusBadge} from '../../shared/DirectoryTable.tsx';
import {WorkspaceIcon} from '../../shared/WorkspaceIcon.tsx';
import {setupGrants} from './item-setup-plan.ts';
import {LoadingLabel} from '../../shared/Loading.tsx';
import {P,productApi} from './product-api.ts';
import {allowed,can,MasterPicker,Unavailable} from './ProductShared.tsx';
import type {Choice,Props} from './ProductShared.tsx';
import {QuickMasterAdd} from './QuickMasterAdd.tsx';
import type {MasterKind} from './product-api.ts';
import {InitialSetupFields} from './InitialSetupFields.tsx';
import {blankSetup,prepareInitialSetup,hasSetup,initialSkuConflict,confirmedImageStages} from './item-setup-plan.ts';
import type {SetupDraft,InitialSetup,ImageStage} from './item-setup-plan.ts';
import {stageMissingImages} from './stage-missing-images.ts';
import {notice} from '../identity/AdminShared.tsx';
import {SkuFields,blankSku,skuPayload} from './ProductSkuFields.tsx';
type UnitDraft={unit:Choice;numerator:string;denominator:string};
const choice=(id:string|null,name:string|null):Choice|null=>id&&name?{id,name}:null;
type Payload=Omit<ProductFamilyCreate,'requestKey'>|Omit<ProductFamilyPatch,'requestKey'>;
function validateRatio(value:string){return /^[1-9][0-9]{0,18}$/.test(value)&&BigInt(value)<=9223372036854775807n;}
export function FamilyForm({props,row,onDone,onCancel,onRefresh,embedded=false,completing=false}:{props:Props;row?:ProductFamilyDetail;embedded?:boolean;completing?:boolean;onDone:(id:string,setup?:InitialSetup)=>void;onCancel:()=>void;onRefresh:()=>void}){
 const {me,onUnauthorized}=props,Frame=embedded?'section':'main',Actions=embedded?InlineActions:Footer;
 const [name,setName]=useState(row?.name??''),[kind,setKind]=useState<'GOODS'|'SERVICE'>(row?.kind??'GOODS'),[brand,setBrand]=useState(choice(row?.brandId??null,row?.brandName??null)),[group,setGroup]=useState(choice(row?.groupId??null,row?.groupName??null)),[category,setCategory]=useState(choice(row?.categoryId??null,row?.categoryName??null)),[tags,setTags]=useState<Choice[]>(row?.tags??[]),[base,setBase]=useState<Choice|null>(()=>row?{id:row.baseUnitId,name:row.baseUnitName,active:row.unitMappings.find(u=>u.unitId===row.baseUnitId)?.active}:null),[serialized,setSerialized]=useState(row?.serialized??false),[hsn,setHsn]=useState(row?.hsn??''),[description,setDescription]=useState(row?.description??''),[units,setUnits]=useState<UnitDraft[]>(()=>row?.unitMappings.filter(u=>u.unitId!==row.baseUnitId).map(u=>({unit:{id:u.unitId,name:u.unitName,active:u.active},numerator:u.numerator,denominator:u.denominator}))??[]),[newUnit,setNewUnit]=useState<Choice|null>(null),[skus,setSkus]=useState([blankSku()]),[setup,setSetup]=useState<SetupDraft[]>([blankSetup()]),[variantKeys,setVariantKeys]=useState([0]),[quick,setQuick]=useState<{kind:MasterKind;target:'brand'|'group'|'category'|'tag'|'base'|'alternate'}|null>(null),[local,setLocal]=useState<Notice|null>(null);
 const submittedSetup=useRef<InitialSetup|undefined>(undefined),variantSequence=useRef(1);
 const [selectedVariant,setSelectedVariant]=useState(0);
 const uploaded=useRef(new Map<File,ImageStage>()),uploadBusy=useRef(false),alive=useRef(true);
 const [uploading,setUploading]=useState(false),[uploadNotice,setUploadNotice]=useState(''),[uploadProgress,setUploadProgress]=useState({done:0,total:0}),[masterNotice,setMasterNotice]=useState('');
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
 async function uploadFiles(files:File[]){
  if(uploadBusy.current||!grants.images||!files.length)return;
  const pending=files.filter(f=>{const stage=uploaded.current.get(f);return !stage||!(Date.parse(stage.expiresAt)>Date.now());});if(!pending.length)return;
  uploadBusy.current=true;setUploading(true);setUploadNotice('');setUploadProgress({done:0,total:pending.length});
  const slots:(ImageStage|undefined)[]=pending.map(()=>undefined);
  try{await stageMissingImages(pending,slots,f=>productApi.stage(f,me.csrfToken),()=>alive.current,done=>{slots.forEach((stage,i)=>{if(stage)uploaded.current.set(pending[i]!,stage);});setUploadProgress({done,total:pending.length});});}
  catch(e){if(alive.current){const n=notice(e);setUploadNotice(n.code==='PRODUCT_IMAGE_STAGE_LIMIT'?'The private upload limit is reached. Remove unuploaded selections, save the item, then add remaining images from its Images tab. Or retry after earlier pending uploads expire.':n.message);if(n.status===401)onUnauthorized();}}
  finally{uploadBusy.current=false;if(alive.current)setUploading(false);}
 }
 const grants=setupGrants(me.deliveredActions),draftRows=skus.map((sku,index)=>({id:String(variantKeys[index]),sku,index,setup:setup[index]??blankSetup()}));
 const activeDraft=draftRows.find(r=>Number(r.id)===selectedVariant)??draftRows[0];
 const draftLabel=(s:typeof skus[number])=>s.attributes.map(a=>[a.name.trim(),a.value.trim()].filter(Boolean).join(': ')).filter(Boolean).join(' · ');
 const quickTrigger=useRef<HTMLButtonElement|null>(null),restoreFocus=useRef(false);
 useLayoutEffect(()=>{if(!quick&&restoreFocus.current){restoreFocus.current=false;quickTrigger.current?.focus({preventScroll:true});quickTrigger.current?.scrollIntoView({block:'nearest'});}},[quick]);
 const action=row?P.edit:P.create,permitted=row?allowed(me,row.allowedActions,P.edit):can(me,P.create);
 const productDraft=JSON.stringify([name,kind,brand?.id,group?.id,category?.id,tags,base?.id,serialized,hsn,description,units,newUnit?.id,skus,setup.map(x=>({...x,files:x.files.map(f=>[f.name,f.size,f.type,f.lastModified])}))]),productDraftInitial=useRef(productDraft);
 const clearDraft=useUnsavedDraft(!completing&&productDraft!==productDraftInitial.current);
 const m=useLogicalMutation<Payload>(action,p=>row?productApi.patchFamily(row.id,p as ProductFamilyPatch,me.csrfToken):productApi.createFamily(p as ProductFamilyCreate,me.csrfToken),ref=>{clearDraft();onDone(ref,submittedSetup.current);},onUnauthorized,me.user.id,'family|'+(row?.id??'new'),productApi.operation);
 const stale=m.error?.code==='STALE_RECORD',error=local??m.error,locked=completing||m.locked||stale||quick!==null||uploading;
 const errorRef=useRef<HTMLDivElement>(null);
 useLayoutEffect(()=>{if(error){errorRef.current?.focus({preventScroll:true});errorRef.current?.scrollIntoView({block:'nearest'});}},[error?.message,error?.field]);
 const addButton=(kind:MasterKind,target:'brand'|'group'|'category'|'tag'|'base'|'alternate',label:string,disabled=false)=>can(me,P.create)&&<button type="button" className="text-button product-quick-trigger" disabled={locked||disabled} onClick={e=>{quickTrigger.current=e.currentTarget;restoreFocus.current=true;setQuick({kind,target});}} aria-label={"Add "+label} title={"Add "+label}>+</button>;
 function applyQuick(value:Choice){if(!quick)return;switch(quick.target){case 'brand':setBrand(value);break;case 'group':setGroup(value);break;case 'category':setCategory(value);break;case 'tag':setTags(old=>old.some(t=>t.id===value.id)?old:[...old,value]);break;case 'base':baseChange(value);break;case 'alternate':setNewUnit(value);break;}clear();setMasterNotice(value.name+' added and selected.');setQuick(null);}
 const clear=()=>{setLocal(null);if(!stale)m.clearError();};
 function baseChange(next:Choice|null){if(next?.id!==base?.id){setUnits([]);setNewUnit(null);}setBase(next);clear();}
 function build():Payload{
  if(!name.trim())throw new FormInputFault('Enter the product name.');
  if(!base)throw new FormInputFault('Choose the base unit.');
  if(newUnit)throw new FormInputFault('Add the selected alternate purchase unit conversion or clear the selection before saving.');
  if(kind==='SERVICE'&&serialized)throw new FormInputFault('Services do not use physical serial stock.');
  if(units.some(u=>!validateRatio(u.numerator)||!validateRatio(u.denominator)))throw new FormInputFault('Enter positive whole-number unit ratios.');
  const data={name:name.trim(),kind,brandId:brand?.id??null,groupId:group?.id??null,categoryId:category?.id??null,baseUnitId:base.id,serialized,hsn:hsn.trim()||null,description:description.trim()||null,tagIds:tags.map(t=>t.id),unitMappings:[{unitId:base.id,numerator:'1',denominator:'1'},...units.map(u=>({unitId:u.unit.id,numerator:u.numerator,denominator:u.denominator}))]};
  if(row)return {...data,expectedVersion:row.version};
  const drafts=skus.map((s,i)=>{try{return skuPayload(s);}catch(e){setSelectedVariant(variantKeys[i]!);throw e;}});
  if(!drafts.length)throw new FormInputFault('Add at least one sellable item.');
  const conflict=initialSkuConflict(drafts);if(conflict){setSelectedVariant(variantKeys[conflict.index]!);throw new FormInputFault(conflict.message);}
  return {...data,skus:drafts};
 }
 function save(){if(uploadBusy.current)return;clear();try{const payload=build();if(!row){const plans=skus.map((s,i)=>{try{const plan=prepareInitialSetup(skuPayload(s),setup[i]??blankSetup(),me.deliveredActions);return {...plan,stages:confirmedImageStages(plan.files,uploaded.current)};}catch(e){setSelectedVariant(variantKeys[i]!);throw e;}});submittedSetup.current=plans.some(hasSetup)?{actor:me.user.id,policyVersion:me.policyVersion,plans}:undefined;}m.submit(payload);}catch(e){setLocal({message:formInputMessage(e,'Review the product details.')});}}
 function addVariant(){const key=variantSequence.current++;setSkus(old=>[...old,blankSku()]);setSetup(old=>[...old,blankSetup()]);setVariantKeys(old=>[...old,key]);setSelectedVariant(key);clear();}
 function removeVariant(index:number){if(locked||skus.length<=1)return;if(!window.confirm('Remove this unsaved item and its entered pricing and photos?'))return;const next=variantKeys.filter((_,n)=>n!==index);for(const f of setup[index]?.files??[])uploaded.current.delete(f);setSkus(old=>old.filter((_,n)=>n!==index));setSetup(old=>old.filter((_,n)=>n!==index));setVariantKeys(next);if(selectedVariant===variantKeys[index])setSelectedVariant(next[Math.min(index,next.length-1)]!);clear();}
 if(!permitted)return <Unavailable onBack={onCancel}/>;
 return <><Frame className={embedded?"product-inline-section product-unified-editor":"workspace-content product-content product-unified-editor enterprise-admin"}>{embedded?<h2>Item details</h2>:<Title title={row?'Edit item':'Add item'} subtitle={row?"Update shared item details.":"Configure item details, serial number / IMEI tracking, variants, pricing, tax and images."} back={completing||m.locked||quick!==null||uploading?undefined:onCancel} action={<div className="product-editor-heading-actions">{!row&&<span className="product-sellable-count"><WorkspaceIcon name="package"/>Sellable items: {skus.length}</span>}<button type="button" className="secondary-button" disabled={completing||m.locked||quick!==null||uploading} onClick={onCancel}>Cancel</button><button form="product-family-form" type="submit" className="primary-button" disabled={locked}><LoadingLabel active={completing||m.state==='pending'}>{row?'Save details':'Save item'}</LoadingLabel></button></div>}/>}
 {masterNotice&&<div className="product-master-confirmation" role="status"><span>✓ {masterNotice}</span><button type="button" className="text-button" aria-label="Dismiss confirmation" onClick={()=>setMasterNotice('')}>×</button></div>}
 {quick&&<QuickMasterAdd key={quick.target} kind={quick.kind} props={props} onSelected={applyQuick} onClose={()=>setQuick(null)}/>}
 <form id="product-family-form" className="product-item-form" noValidate onSubmit={e=>{e.preventDefault();if(!locked)save();}}>
 <fieldset disabled={locked} className="product-item-fieldset product-unified-layout">
 <section className="workspace-card admin-form product-section product-basic-section"><h2><WorkspaceIcon name="clipboard"/>Basic information</h2><p className="product-section-description">Shared details for all sellable items.</p><div className="product-grid">
 <Field label="Item name" id="name" error={error}><input className="admin-input" id="name" required maxLength={160} value={name} disabled={locked} onChange={e=>{setName(e.target.value);clear();}}/></Field>
 <Field label="Item type" id="kind" error={error}><select className="admin-select" id="kind" value={kind} disabled={locked} onChange={e=>{const k=e.target.value==='SERVICE'?'SERVICE':'GOODS';setKind(k);if(k==='SERVICE')setSerialized(false);clear();}}><option value="GOODS">Goods</option><option value="SERVICE">Service</option></select></Field>
 </div><div className="product-grid">{([{kind:'brand',label:'Brand',value:brand,set:setBrand},{kind:'group',label:'Group',value:group,set:setGroup},{kind:'category',label:'Category',value:category,set:setCategory}] as const).map(c=><div key={c.kind} className="product-quick-field"><MasterPicker kind={c.kind} label={c.label} id={c.kind+'Id'} selected={c.value} onSelect={v=>{c.set(v);clear();}} onUnauthorized={onUnauthorized} optional disabled={locked} error={error}/>{addButton(c.kind,c.kind,c.label.toLowerCase())}</div>)}<Field label="HSN (optional)" id="hsn" error={error}><input className="admin-input" id="hsn" maxLength={16} value={hsn} disabled={locked} onChange={e=>{setHsn(e.target.value);clear();}}/></Field></div>
 {tags.map(t=><div className="product-tag" key={t.id}><span>{t.name}{t.active===false?' · Inactive':''}</span><button className="text-button" type="button" disabled={locked} onClick={()=>{setTags(old=>old.filter(x=>x.id!==t.id));clear();}}>Remove</button></div>)}
 <div className="product-quick-field"><MasterPicker kind="tag" label="Tags" id="tagIds" selected={null} onSelect={v=>{if(v&&!tags.some(t=>t.id===v.id))setTags(old=>[...old,v]);clear();}} onUnauthorized={onUnauthorized} disabled={locked} error={error}/>{addButton("tag","tag","tag")}</div>
 <Field label="Description (optional)" id="description" error={error}><textarea className="admin-input" id="description" maxLength={10000} rows={4} value={description} disabled={locked} onChange={e=>{setDescription(e.target.value);clear();}}/></Field>
 </section>
 <section className="workspace-card admin-form product-section product-unit-section"><h2><WorkspaceIcon name="warehouse"/>Stock tracking &amp; units</h2><p className="product-section-description">Choose how inventory is tracked and measured.</p><div className="product-grid"><div className="product-quick-field"><MasterPicker kind="unit" label="Base unit" id="baseUnitId" selected={base} onSelect={baseChange} onUnauthorized={onUnauthorized} disabled={locked} error={error}/>{addButton("unit","base","unit")}</div>
 <Field label="Serial number / IMEI tracking" id="serialized" error={error}><select className="admin-select" id="serialized" aria-describedby="product-serial-guidance" disabled={locked||kind==='SERVICE'} value={String(serialized)} onChange={e=>{setSerialized(e.target.value==='true');clear();}}><option value="false">{kind==='SERVICE'?'Not applicable':'No — quantity tracking'}</option><option value="true">Yes — serial tracking</option></select></Field></div><div id="product-serial-guidance" className="product-tracking-info"><strong>{kind==='SERVICE'?'No physical inventory':serialized?'Serial numbers and IMEIs':'Quantity-based inventory'}</strong><p className="workspace-note">{kind==='SERVICE'?'Services do not use physical stock or serial numbers.':serialized?'All variants inherit this setting. Enter the unique serial number of each physical unit and its IMEI number(s), if applicable, when receiving stock through Stock inward or Purchases after saving the item.':'Choose serial tracking for devices or appliances that require individual serial numbers or IMEIs. Otherwise, stock is recorded by quantity through Stock inward or Purchases after saving.'}</p></div>


 <details className="product-advanced" open={units.length>0||undefined}><summary>Alternate purchase / stock units &amp; conversions</summary><p className="workspace-note">{base?base.name+' has base ratio 1 / 1.':'Choose the base unit first.'} Changing the base unit resets alternate conversions for review.</p>
 {units.map((u,j)=><section className="product-conversion" key={u.unit.id}><strong>{u.unit.name}</strong><div className="product-grid">{(['numerator','denominator'] as const).map(k=><Field key={k} label={k==='numerator'?'Numerator':'Denominator'} id={k+'-'+j}><input className="admin-input" id={k+'-'+j} inputMode="numeric" pattern="[1-9][0-9]*" maxLength={19} required value={u[k]} disabled={locked} onChange={e=>{setUnits(old=>old.map((x,n)=>n===j?{...x,[k]:e.target.value}:x));clear();}}/></Field>)}</div><button type="button" className="text-button" disabled={locked} onClick={()=>setUnits(old=>old.filter((_,n)=>n!==j))}>Remove conversion</button></section>)}
 <div className="product-quick-field"><MasterPicker kind="unit" label="Alternate purchase / stock unit" id="alternate-unit" selected={newUnit} onSelect={v=>{setNewUnit(v);clear();}} onUnauthorized={onUnauthorized} optional disabled={locked||!base}/>{addButton("unit","alternate","unit",!base)}</div>
 {newUnit&&<p className="workspace-note">{newUnit.id===base?.id||units.some(u=>u.unit.id===newUnit.id)?'This unit is already configured. Clear the selection or choose another unit.':'Add the selected unit and review its conversion ratio before saving.'}</p>}
 <button type="button" className="secondary-button" disabled={locked||!newUnit||newUnit.id===base?.id||units.some(u=>u.unit.id===newUnit?.id)} onClick={()=>{if(newUnit){setUnits(old=>[...old,{unit:newUnit,numerator:'1',denominator:'1'}]);setNewUnit(null);clear();}}}>Add conversion</button>
 </details></section>
 {!row&&<section className="workspace-card admin-form product-section product-variants">
 <div className="product-editor-section-heading"><div><h2><WorkspaceIcon name="package"/>{skus.length===1?'Sellable item':'Variants (sellable items)'}</h2><p className="workspace-note">Configure each variant independently. Stock tracking is shared.</p></div><button type="button" className="secondary-button" disabled={locked} onClick={addVariant}>+ Add variant</button></div>
 {skus.length>1&&<DirectoryTable label="Draft sellable items" rows={draftRows} columns={[
 {key:'variant',label:'Variant',primary:true,render:r=><button type="button" className="product-draft-select text-button" aria-expanded={activeDraft?.id===r.id} aria-controls="product-draft-editor" disabled={locked} onClick={()=>setSelectedVariant(Number(r.id))}><WorkspaceIcon name={activeDraft?.id===r.id?'chevronDown':'chevron'}/>{draftLabel(r.sku)||'Variant '+(r.index+1)}</button>},
 {key:'code',label:'Item code',render:r=>r.sku.itemCode||'Not entered'},
 {key:'barcode',label:'Barcode',render:r=>r.sku.barcode||'Not entered'},
 ...(grants.pair?[{key:'price',label:'Selling price (INR)',numeric:true,render:(r:typeof draftRows[number])=>r.setup.sale.trim()||'Not configured'}]:[]),
 {key:'status',label:'Status',render:r=><StatusBadge active={r.sku.active}/>},
 ...(grants.images?[{key:'images',label:'Images',numeric:true,render:(r:typeof draftRows[number])=>r.setup.files.length}]:[]),
 {key:'actions',label:'Actions',render:r=>locked?null:<RecordActions name={draftLabel(r.sku)||r.sku.itemCode||'Variant '+(r.index+1)} scopeKey={me.policyVersion+'|draft|'+r.id} actions={[{label:'Edit variant',path:'edit'},{label:'Remove unsaved variant',path:'remove',danger:true}]} onNavigate={action=>{if(action==='edit')setSelectedVariant(Number(r.id));else if(action==='remove')removeVariant(r.index);}} onUnauthorized={onUnauthorized}/>}
 ]}/>}
 {activeDraft&&<div key={activeDraft.id} id="product-draft-editor" className="product-editor-variant"><div className="product-editor-variant-head"><strong>{skus.length===1?'Item configuration':'Variant '+(activeDraft.index+1)+': '+(draftLabel(activeDraft.sku)||'Enter variant details')}</strong>{skus.length>1&&<button type="button" className="text-button" disabled={locked} onClick={()=>removeVariant(activeDraft.index)}>Remove variant</button>}</div>
 <div className="product-editor-columns"><section className="product-editor-column"><h3><WorkspaceIcon name="tag"/>Item identification</h3><SkuFields index={activeDraft.index} draft={activeDraft.sku} onChange={x=>{setSkus(old=>old.map((a,n)=>activeDraft.index===n?x:a));clear();}} disabled={locked} error={error} inlineAttributes={true}/></section>
 {(grants.sale||grants.cost)&&<section className="product-editor-column"><InitialSetupFields props={props} index={activeDraft.index} draft={activeDraft.setup} section="pricing" disabled={locked} onChange={value=>{setSetup(old=>old.map((x,i)=>i===activeDraft.index?value:x));clear();}}/></section>}
 {grants.images&&<section className="product-editor-column"><InitialSetupFields props={props} index={activeDraft.index} draft={activeDraft.setup} section="images" disabled={locked} uploaded={uploaded.current} uploading={uploading} uploadNotice={uploadNotice} uploadProgress={uploadProgress} onRetry={()=>void uploadFiles(activeDraft.setup.files)} onChange={value=>{for(const f of activeDraft.setup.files)if(!value.files.includes(f))uploaded.current.delete(f);setSetup(old=>old.map((x,i)=>i===activeDraft.index?value:x));clear();void uploadFiles(value.files.filter(f=>!activeDraft.setup.files.includes(f)));}}/></section>}</div></div>}
 </section>}
 <div className="product-save-note"><div ref={errorRef} tabIndex={error?-1:undefined}><Alert value={error}/></div><p className="workspace-note">{row?'Saving updates shared item details only. Existing variants, prices and stock are unchanged.':'Sellable items are transaction identities, not stock quantities. Images upload when selected. Save confirms item details, pricing and image links. Stock is recorded through Inventory.'}</p></div>
 </fieldset>
 </form>{stale&&<button className="secondary-button" onClick={onRefresh}>Refresh product before retrying</button>}<UnknownActions mutation={m}/></Frame>
 <Actions><button type="button" className="secondary-button" disabled={completing||m.locked||quick!==null||uploading} onClick={onCancel}>Cancel</button><button form="product-family-form" type="submit" className="primary-button" disabled={locked}><LoadingLabel active={completing||m.state==='pending'}>{row?"Save details":"Save item"}</LoadingLabel></button></Actions></>;
}

function InlineActions({children}:{children:import("react").ReactNode}){return <div className="product-inline-actions">{children}</div>;}
