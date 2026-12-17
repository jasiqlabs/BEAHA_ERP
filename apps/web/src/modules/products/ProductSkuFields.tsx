import {FormInputFault} from '../../shared/api.ts';
import type {ProductSkuDraft,ProductSkuView} from '@beaha/contracts';
import {Field} from '../identity/AdminShared.tsx';
import type {Notice} from '../identity/AdminShared.tsx';
export type SkuDraft={itemCode:string;barcode:string;active:boolean;attributes:{name:string;value:string}[]};
export const blankSku=():SkuDraft=>({itemCode:'',barcode:'',active:true,attributes:[]});
export const fromSku=(s:ProductSkuView):SkuDraft=>({itemCode:s.itemCode,barcode:s.barcode??'',active:s.active,attributes:Object.entries(s.attributes).map(([name,value])=>({name,value}))});
export function skuPayload(s:SkuDraft):ProductSkuDraft{
 const names=s.attributes.map(a=>a.name.trim());
 if(names.some((n,i)=>!n||!s.attributes[i]?.value.trim())||new Set(names).size!==names.length)throw new FormInputFault('Use distinct attribute names and enter each value.');
 if(!s.itemCode.trim())throw new FormInputFault('Enter an item code for every sellable item.');
 return {itemCode:s.itemCode.trim(),barcode:s.barcode.trim()||null,active:s.active,attributes:Object.fromEntries(s.attributes.map(a=>[a.name.trim(),a.value.trim()]))};
}
export function SkuFields({draft,onChange,disabled,error,index,showStatus=true,inlineAttributes=false}:{draft:SkuDraft;onChange:(s:SkuDraft)=>void;disabled:boolean;error:Notice|null;index:number;showStatus?:boolean;inlineAttributes?:boolean}){
 const update=(patch:Partial<SkuDraft>)=>onChange({...draft,...patch});
 return <div className="product-draft-sku"><div className="product-sku-identity">
 <Field label="Item code" id={'itemCode-'+index} error={error?.field==="itemCode"?{...error,field:"itemCode-"+index}:null}><input id={'itemCode-'+index} className="admin-input" required maxLength={80} value={draft.itemCode} disabled={disabled} aria-invalid={error?.field==='itemCode'} onChange={e=>update({itemCode:e.target.value})}/></Field>
 <Field label="Barcode (optional)" id={'barcode-'+index} error={error?.field==="barcode"?{...error,field:"barcode-"+index}:null}><input id={'barcode-'+index} className="admin-input" maxLength={120} value={draft.barcode} disabled={disabled} aria-invalid={error?.field==='barcode'} onChange={e=>update({barcode:e.target.value})}/></Field>
 {showStatus&&<Field label="Item status" id={'sku-active-'+index}><select className="admin-select" id={'sku-active-'+index} disabled={disabled} value={String(draft.active)} onChange={e=>update({active:e.target.value==='true'})}><option value="true">Active</option><option value="false">Inactive</option></select></Field>}
 </div><details className="product-advanced" open={inlineAttributes||draft.attributes.length>0||undefined}><summary>Variant attributes (optional)</summary><p className="workspace-note">Leave empty for an item without variants. Add attributes such as colour, storage or size.</p>
 {draft.attributes.map((a,j)=><div className="product-attribute" key={j}><Field label="Attribute name" id={'attribute-name-'+index+'-'+j}><input className="admin-input" id={'attribute-name-'+index+'-'+j} value={a.name} disabled={disabled} onChange={e=>update({attributes:draft.attributes.map((x,k)=>k===j?{...x,name:e.target.value}:x)})}/></Field><Field label="Value" id={'attribute-value-'+index+'-'+j}><input className="admin-input" id={'attribute-value-'+index+'-'+j} value={a.value} disabled={disabled} onChange={e=>update({attributes:draft.attributes.map((x,k)=>k===j?{...x,value:e.target.value}:x)})}/></Field><button type="button" className="text-button" disabled={disabled} onClick={()=>update({attributes:draft.attributes.filter((_,k)=>k!==j)})} aria-label={"Remove attribute "+(j+1)} title="Remove attribute">×</button></div>)}
 <button type="button" className="secondary-button" disabled={disabled||draft.attributes.length>=10} onClick={()=>update({attributes:[...draft.attributes,{name:'',value:''}]})}>Add attribute</button></details>

 </div>;
}
