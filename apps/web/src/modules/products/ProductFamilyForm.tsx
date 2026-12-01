import {FormInputFault,formInputMessage} from '../../shared/api.ts';
import {useState,useRef} from 'react';
import type {ProductFamilyCreate,ProductFamilyPatch,ProductFamilyDetail} from '@beaha/contracts';
import {Alert,Field,Footer,ReadField,Title,UnknownActions,useLogicalMutation,useUnsavedDraft} from '../identity/AdminShared.tsx';
import type {Notice} from '../identity/AdminShared.tsx';
import {LoadingLabel} from '../../shared/Loading.tsx';
import {P,productApi} from './product-api.ts';
import {allowed,can,MasterPicker,Unavailable} from './ProductShared.tsx';
import type {Choice,Props} from './ProductShared.tsx';
import {SkuFields,blankSku,skuPayload} from './ProductSkuFields.tsx';
type UnitDraft={unit:Choice;numerator:string;denominator:string};
const choice=(id:string|null,name:string|null):Choice|null=>id&&name?{id,name}:null;
type Payload=Omit<ProductFamilyCreate,'requestKey'>|Omit<ProductFamilyPatch,'requestKey'>;
function validateRatio(value:string){return /^[1-9][0-9]{0,18}$/.test(value)&&BigInt(value)<=9223372036854775807n;}
export function FamilyForm({props,row,onDone,onCancel,onRefresh}:{props:Props;row?:ProductFamilyDetail;onDone:(id:string)=>void;onCancel:()=>void;onRefresh:()=>void}){
 const {me,onUnauthorized}=props;
 const [name,setName]=useState(row?.name??''),[kind,setKind]=useState<'GOODS'|'SERVICE'>(row?.kind??'GOODS'),[brand,setBrand]=useState(choice(row?.brandId??null,row?.brandName??null)),[group,setGroup]=useState(choice(row?.groupId??null,row?.groupName??null)),[category,setCategory]=useState(choice(row?.categoryId??null,row?.categoryName??null)),[tags,setTags]=useState<Choice[]>(row?.tags??[]),[base,setBase]=useState<Choice|null>(()=>row?{id:row.baseUnitId,name:row.baseUnitName,active:row.unitMappings.find(u=>u.unitId===row.baseUnitId)?.active}:null),[serialized,setSerialized]=useState(row?.serialized??false),[hsn,setHsn]=useState(row?.hsn??''),[description,setDescription]=useState(row?.description??''),[units,setUnits]=useState<UnitDraft[]>(()=>row?.unitMappings.filter(u=>u.unitId!==row.baseUnitId).map(u=>({unit:{id:u.unitId,name:u.unitName,active:u.active},numerator:u.numerator,denominator:u.denominator}))??[]),[newUnit,setNewUnit]=useState<Choice|null>(null),[skus,setSkus]=useState([blankSku()]),[step,setStep]=useState(0),[local,setLocal]=useState<Notice|null>(null);
 const action=row?P.edit:P.create,permitted=row?allowed(me,row.allowedActions,P.edit):can(me,P.create);
 const productDraft=JSON.stringify([name,kind,brand?.id,group?.id,category?.id,tags,base?.id,serialized,hsn,description,units,newUnit?.id,skus]),productDraftInitial=useRef(productDraft);
 const clearDraft=useUnsavedDraft(productDraft!==productDraftInitial.current);
 const m=useLogicalMutation<Payload>(action,p=>row?productApi.patchFamily(row.id,p as ProductFamilyPatch,me.csrfToken):productApi.createFamily(p as ProductFamilyCreate,me.csrfToken),ref=>{clearDraft();onDone(ref);},onUnauthorized,me.user.id,'family|'+(row?.id??'new'),productApi.operation);
 const stale=m.error?.code==='STALE_RECORD',review= row?2:3, error=local??m.error;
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
 function advance(){clear();try{if(step===0&&!name.trim())throw new FormInputFault('Enter the product name.');if(step===1&&(!base||units.some(u=>!validateRatio(u.numerator)||!validateRatio(u.denominator))))throw new FormInputFault('Choose a base unit and enter valid positive whole-number ratios.');if(step+1===review)build();setStep(s=>s+1);}catch(e){setLocal({message:formInputMessage(e,'Review the product details.')});}}
 function save(){clear();try{m.submit(build());}catch(e){setLocal({message:formInputMessage(e,'Review the product details.')});}}
 if(!permitted)return <Unavailable onBack={onCancel}/>;
 const title=step===0?'Product identity':step===1?'Product details':step===review?'Review product':'Sellable SKUs';
 return <><main className="workspace-content product-content"><Title title={title} subtitle={(row?'Edit product':'Create product')+' · Step '+(step+1)+' of '+(review+1)} back={m.locked?undefined:step===0?onCancel:()=>{clear();setStep(v=>v-1);}}/>
 <form id="product-family-form" className="workspace-card admin-form product-form" onSubmit={e=>{e.preventDefault();if(!m.locked&&!stale){if(step===review)save();else advance();}}}>
 {step===0&&<>
 <Field label="Product name" id="name" error={error}><input className="admin-input" id="name" required maxLength={160} value={name} disabled={m.locked} onChange={e=>{setName(e.target.value);clear();}}/></Field>
 <Field label="Kind" id="kind" error={error}><select className="admin-select" id="kind" value={kind} disabled={m.locked} onChange={e=>{const k=e.target.value==='SERVICE'?'SERVICE':'GOODS';setKind(k);if(k==='SERVICE')setSerialized(false);clear();}}><option value="GOODS">Goods</option><option value="SERVICE">Service</option></select></Field>
 <div className="product-grid">{([{kind:'brand',label:'Brand',value:brand,set:setBrand},{kind:'group',label:'Group',value:group,set:setGroup},{kind:'category',label:'Category',value:category,set:setCategory}] as const).map(c=><MasterPicker key={c.kind} kind={c.kind} label={c.label} id={c.kind+'Id'} selected={c.value} onSelect={v=>{c.set(v);clear();}} onUnauthorized={onUnauthorized} optional disabled={m.locked} error={error}/>)}</div>
 <h3>Tags</h3>{tags.map(t=><div className="product-tag" key={t.id}><span>{t.name}{t.active===false?' · Inactive':''}</span><button className="text-button" type="button" disabled={m.locked} onClick={()=>{setTags(old=>old.filter(x=>x.id!==t.id));clear();}}>Remove</button></div>)}
 <MasterPicker kind="tag" label="Add tag" id="tagIds" selected={null} onSelect={v=>{if(v&&!tags.some(t=>t.id===v.id))setTags(old=>[...old,v]);clear();}} onUnauthorized={onUnauthorized} disabled={m.locked} error={error}/>
 </>}
 {step===1&&<>
 <MasterPicker kind="unit" label="Base unit" id="baseUnitId" selected={base} onSelect={baseChange} onUnauthorized={onUnauthorized} disabled={m.locked} error={error}/>
 <Field label="Serialized stock" id="serialized" error={error}><select className="admin-select" id="serialized" disabled={m.locked||kind==='SERVICE'} value={String(serialized)} onChange={e=>{setSerialized(e.target.value==='true');clear();}}><option value="false">{kind==='SERVICE'?'Not applicable':'No'}</option><option value="true">Yes</option></select></Field>{kind==='SERVICE'&&<p className="workspace-note">Services do not use physical serial stock.</p>}
 <Field label="HSN (optional)" id="hsn" error={error}><input className="admin-input" id="hsn" maxLength={16} value={hsn} disabled={m.locked} onChange={e=>{setHsn(e.target.value);clear();}}/></Field>
 <Field label="Description (optional)" id="description" error={error}><textarea className="admin-input" id="description" maxLength={10000} rows={4} value={description} disabled={m.locked} onChange={e=>{setDescription(e.target.value);clear();}}/></Field>
 <h3>Unit conversions</h3><p className="workspace-note">{base?base.name+' has base ratio 1 / 1.':'Choose the base unit first.'} Changing the base unit resets alternate conversions for review.</p>
 {units.map((u,j)=><section className="product-conversion" key={u.unit.id}><strong>{u.unit.name}</strong><div className="product-grid">{(['numerator','denominator'] as const).map(k=><Field key={k} label={k==='numerator'?'Numerator':'Denominator'} id={k+'-'+j}><input className="admin-input" id={k+'-'+j} inputMode="numeric" pattern="[1-9][0-9]*" maxLength={19} required value={u[k]} disabled={m.locked} onChange={e=>{setUnits(old=>old.map((x,n)=>n===j?{...x,[k]:e.target.value}:x));clear();}}/></Field>)}</div><button type="button" className="text-button" disabled={m.locked} onClick={()=>setUnits(old=>old.filter((_,n)=>n!==j))}>Remove conversion</button></section>)}
 <MasterPicker kind="unit" label="Alternate unit" id="alternate-unit" selected={newUnit} onSelect={setNewUnit} onUnauthorized={onUnauthorized} disabled={m.locked||!base}/>
 <button type="button" className="secondary-button" disabled={m.locked||!newUnit||newUnit.id===base?.id||units.some(u=>u.unit.id===newUnit?.id)} onClick={()=>{if(newUnit){setUnits(old=>[...old,{unit:newUnit,numerator:'1',denominator:'1'}]);setNewUnit(null);clear();}}}>Add conversion</button>
 </>}
 {!row&&step===2&&<><p>At least one sellable item is required.</p>{skus.map((s,j)=><section key={j} className="product-conversion"><h3>Item {j+1}</h3><SkuFields index={j} draft={s} onChange={x=>{setSkus(old=>old.map((a,n)=>j===n?x:a));clear();}} disabled={m.locked} error={error}/>{skus.length>1&&<button type="button" className="text-button" disabled={m.locked} onClick={()=>setSkus(old=>old.filter((_,n)=>n!==j))}>Remove item</button>}</section>)}<button type="button" className="secondary-button" disabled={m.locked} onClick={()=>setSkus(old=>[...old,blankSku()])}>Add sellable item</button></>}
 {step===review&&<><div className="product-grid"><ReadField label="Product" value={name}/><ReadField label="Kind" value={kind==='GOODS'?'Goods':'Service'}/><ReadField label="Brand" value={brand?.name??'Not selected'}/><ReadField label="Group" value={group?.name??'Not selected'}/><ReadField label="Category" value={category?.name??'Not selected'}/><ReadField label="Tags" value={tags.map(t=>t.name).join(', ')||'Not selected'}/><ReadField label="Base unit" value={base?.name??'Not selected'}/><ReadField label="Serialized stock" value={serialized?'Yes':kind==='SERVICE'?'Not applicable':'No'}/><ReadField label="HSN" value={hsn||'Not configured'}/><ReadField label="Description" value={description||'Not entered'}/></div>
 <h3>Conversions</h3><p>{base?.name}: 1 / 1</p>{units.map(u=><p key={u.unit.id}>{u.unit.name}: {u.numerator} / {u.denominator}</p>)}{!row&&<><h3>Sellable items</h3>{skus.map((s,j)=><p key={j}>{s.itemCode} · {s.barcode||'No barcode'} · {s.attributes.map(a=>a.name+': '+a.value).join(' · ')||'Default item'} · {s.active?'Active':'Inactive'}</p>)}</>}
 <p className="workspace-note">{row?'Saving updates the family only. Manage existing SKUs separately.':'The family, units and sellable items will save together.'}</p>
 <div className="admin-actions"><button type="button" className="secondary-button" disabled={m.locked} onClick={()=>setStep(0)}>Edit identity</button><button type="button" className="secondary-button" disabled={m.locked} onClick={()=>setStep(1)}>Edit details</button>{!row&&<button type="button" className="secondary-button" disabled={m.locked} onClick={()=>setStep(2)}>Edit items</button>}</div></>}
 </form><Alert value={error}/>{stale&&<button className="secondary-button" onClick={onRefresh}>Refresh product before retrying</button>}<UnknownActions mutation={m}/></main>
 <Footer><button type="button" className="secondary-button" disabled={m.locked} onClick={onCancel}>Cancel</button><button form="product-family-form" type="submit" className="primary-button" disabled={m.locked||stale}><LoadingLabel active={m.state==='pending'}>{step===review?'Save product':step+1===review?'Review product':'Next'}</LoadingLabel></button></Footer></>;
}
