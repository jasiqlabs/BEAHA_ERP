import {formInputMessage} from '../../shared/api.ts';
import {useRef,useState} from 'react';
import type {ProductFamilyDetail,ProductSkuView,ProductSkuCreate,ProductSkuPatch,ProductStatus} from '@beaha/contracts';
import {Alert,Busy,Footer,ReadField,Title,Pager,UnknownActions,useLogicalMutation,useUnsavedDraft} from '../identity/AdminShared.tsx';
import {DirectoryTable,StatusBadge} from '../../shared/DirectoryTable.tsx';
import {LoadingLabel} from '../../shared/Loading.tsx';
import {P,productApi,variantLabel} from './product-api.ts';
import {allowed,can,root,useCursor,useLoad,Empty,Retry,Unavailable} from './ProductShared.tsx';
import type {Props} from './ProductShared.tsx';
import {SkuFields,blankSku,fromSku,skuPayload} from './ProductSkuFields.tsx';
import {FamilyForm} from './ProductFamilyForm.tsx';
import {ProductRates} from './ProductRates.tsx';
import {R} from './pricing-api.ts';
import {I} from '../inventory/inventory-api.ts';
import {L} from '../locations/location-api.ts';
import {ProductImages} from './ProductImages.tsx';
type Target={id:string;active:boolean;version:string;allowedActions:string[]};
function StatusForm({props,row,label,scope,save,onDone,onCancel,onRefresh}:{props:Props;row:Target;label:string;scope:string;save:(p:ProductStatus)=>Promise<{resultRef:string}>;onDone:()=>void;onCancel:()=>void;onRefresh:()=>void}){
 const [confirm,setConfirm]=useState(false),verb=row.active?'Deactivate':'Activate';
 const m=useLogicalMutation<Omit<ProductStatus,'requestKey'>>(P.status,save,onDone,props.onUnauthorized,props.me.user.id,scope,productApi.operation);
 if(!allowed(props.me,row.allowedActions,P.status))return <Unavailable onBack={onCancel}/>;
 return <><main className="workspace-content product-content"><Title title={verb+' '+label} back={m.locked?undefined:onCancel}/><section className="workspace-card admin-form product-form"><ReadField label="New status" value={row.active?'Inactive':'Active'}/><p>Existing references and history are retained. {row.active?'New selection is unavailable.':'Selection also requires an active family.'}</p><label className="admin-check"><input type="checkbox" checked={confirm} disabled={m.locked} onChange={e=>setConfirm(e.target.checked)}/>I confirm this change.</label></section><Alert value={m.error}/>{m.error?.code==='STALE_RECORD'&&<button className="secondary-button" onClick={onRefresh}>Refresh record</button>}<UnknownActions mutation={m}/></main><Footer><button className="secondary-button" disabled={m.locked} onClick={onCancel}>Cancel</button><button className="primary-button" disabled={!confirm||m.locked||m.error?.code==='STALE_RECORD'} onClick={()=>m.submit({active:!row.active,expectedVersion:row.version})}><LoadingLabel active={m.state==='pending'}>{verb}</LoadingLabel></button></Footer></>;
}
function SkuEditor({props,family,row,onDone,onCancel,onRefresh}:{props:Props;family:ProductFamilyDetail;row?:ProductSkuView;onDone:(ref:string)=>void;onCancel:()=>void;onRefresh:()=>void}){
 const {me,onUnauthorized}=props,[draft,setDraft]=useState(row?fromSku(row):blankSku()),[error,setError]=useState<string|null>(null);
 const originalDraft=useRef(JSON.stringify(draft));const clearDraft=useUnsavedDraft(JSON.stringify(draft)!==originalDraft.current);
 type Payload=Omit<ProductSkuCreate,'requestKey'>|Omit<ProductSkuPatch,'requestKey'>;
 const m=useLogicalMutation<Payload>(row?P.edit:P.create,p=>row?productApi.patchSku(family.id,row.id,p as ProductSkuPatch,me.csrfToken):productApi.createSku(family.id,p as ProductSkuCreate,me.csrfToken),ref=>{clearDraft();onDone(ref);},onUnauthorized,me.user.id,'sku|'+family.id+'|'+(row?.id??'new'),productApi.operation);
 if(row?!allowed(me,row.allowedActions,P.edit):!can(me,P.create))return <Unavailable onBack={onCancel}/>;
 const stale=m.error?.code==='STALE_RECORD';
 return <><main className="workspace-content product-content"><Title title={row?'Edit sellable item':'Add sellable item'} subtitle={family.name} back={m.locked?undefined:onCancel}/><form id="sku-form" className="workspace-card admin-form product-form" onSubmit={e=>{e.preventDefault();if(m.locked||stale)return;try{const data=skuPayload(draft);setError(null);if(row){const {active:_active,...fields}=data;m.submit({...fields,expectedVersion:row.version});}else m.submit(data);}catch(e){setError(formInputMessage(e,'Review item details.'));}}}><SkuFields index={0} draft={draft} onChange={s=>{setDraft(s);setError(null);if(!stale)m.clearError();}} disabled={m.locked} error={m.error} showStatus={!row}/></form><Alert value={error?{message:error}:m.error}/>{stale&&<button className="secondary-button" onClick={onRefresh}>Refresh item</button>}<UnknownActions mutation={m}/></main><Footer><button className="secondary-button" disabled={m.locked} onClick={onCancel}>Cancel</button><button className="primary-button" type="submit" form="sku-form" disabled={m.locked||stale}><LoadingLabel active={m.state==='pending'}>Save item</LoadingLabel></button></Footer></>;
}
function SkuList({props,family}:{props:Props;family:ProductFamilyDetail}){
 const {me,onNavigate,onUnauthorized}=props,pages=useCursor(),result=useLoad(()=>productApi.skus(family.id,{cursor:pages.cursor,limit:25}),family.id+'|'+(pages.cursor??''),onUnauthorized);
 const base=root+'/'+family.id+'/skus';
 return <main className="workspace-content product-content"><Title title="Item variants" subtitle={family.name} back={()=>onNavigate(root+'/'+family.id)} action={can(me,P.create)&&<button className="primary-button" onClick={()=>onNavigate(base+'/new')}>Add variant</button>}/>
 {result.busy?<Busy/>:result.error?<Retry error={result.error} reload={result.reload}/>:result.data?.items.length?<DirectoryTable label="Sellable items" rows={result.data.items} columns={[
 {key:'item',label:'Item code',primary:true,render:r=>r.itemCode},{key:'variant',label:'Variant',render:r=>variantLabel(r.attributes)},{key:'barcode',label:'Barcode',render:r=>r.barcode??'—'},{key:'status',label:'Status',render:r=><StatusBadge active={r.active}/>},{key:'selection',label:'New selection',render:r=>r.eligible?'Available':'Unavailable'},{key:'actions',label:'Actions',render:r=><button className="text-button" onClick={()=>onNavigate(base+'/'+r.id)}>Open</button>}
 ]}><Pager count={result.data.items.length} busy={result.busy} previous={pages.previous} next={!!result.data.nextCursor} onPrevious={pages.back} onNext={()=>result.data?.nextCursor&&pages.next(result.data.nextCursor)}/></DirectoryTable>:<><Empty/>{pages.previous&&<button className="secondary-button" onClick={pages.back}>Previous page</button>}</>}</main>;
}
function FamilyOverview({props,row}:{props:Props;row:ProductFamilyDetail}){
 const {me,onNavigate}=props,base=root+'/'+row.id;
 return <main className="workspace-content product-content"><Title title={row.name} subtitle="Product details" back={()=>onNavigate(root)} action={<StatusBadge active={row.active}/>}/><section className="workspace-card admin-form product-form"><div className="product-grid">
 <ReadField label="Kind" value={row.kind==='GOODS'?'Goods':'Service'}/><ReadField label="Brand" value={row.brandName??'Not selected'}/><ReadField label="Group" value={row.groupName??'Not selected'}/><ReadField label="Category" value={row.categoryName??'Not selected'}/><ReadField label="Base unit" value={row.baseUnitName}/><ReadField label="Serialized" value={row.serialized?'Yes':row.kind==='SERVICE'?'Not applicable':'No'}/><ReadField label="HSN" value={row.hsn??'Not configured'}/><ReadField label="Description" value={row.description??'Not entered'}/><ReadField label="Tags" value={row.tags.map(t=>t.name+(t.active?'':' (inactive)')).join(', ')||'Not selected'}/></div><h3>Unit conversions</h3>{row.unitMappings.map(u=><p key={u.unitId}>{u.unitName}: {u.numerator} / {u.denominator}{u.active?'':' · Inactive'}</p>)}
 <div className="admin-actions">{allowed(me,row.allowedActions,P.edit)&&<button className="primary-button" onClick={()=>onNavigate(base+'/edit')}>Edit item</button>}<button className="secondary-button" onClick={()=>onNavigate(base+'/skus')}>Manage variants</button>{allowed(me,row.allowedActions,P.status)&&<button className="secondary-button" onClick={()=>onNavigate(base+'/status')}>{row.active?'Deactivate':'Activate'}</button>}</div></section>
 <section className="workspace-card admin-list"><h2>Item variants &amp; setup</h2>{row.skus.items.map(s=><article key={s.id} className="admin-row"><div><strong>{s.itemCode}</strong><p>{variantLabel(s.attributes)} · {s.barcode??'No barcode'}</p><p>{s.eligible?'Available for new selection':'Unavailable for new selection'}</p></div><div className="product-row-actions"><button className="text-button" onClick={()=>onNavigate(base+'/skus/'+s.id)}>Open item</button>{can(me,R.view)&&<button className="text-button" onClick={()=>onNavigate(base+'/skus/'+s.id+'/rates')}>Pricing</button>}{can(me,R.costView)&&<button className="text-button" onClick={()=>onNavigate(base+'/skus/'+s.id+'/cost')}>Purchase cost</button>}{(can(me,P.imageView)||(allowed(me,s.allowedActions,P.edit)&&can(me,P.imageUpload)))&&<button className="text-button" onClick={()=>onNavigate(base+'/skus/'+s.id+'/images')}>Images</button>}</div></article>)}{row.skus.nextCursor&&<button className="text-button" onClick={()=>onNavigate(base+'/skus')}>View all items</button>}</section></main>;
}
function SkuRoute({props,family,skuId,mode}:{props:Props;family:ProductFamilyDetail;skuId:string;mode:string|undefined}){
 const {me,onNavigate,onUnauthorized}=props,base=root+'/'+family.id+'/skus',path=base+'/'+skuId;
 const result=useLoad(()=>productApi.sku(family.id,skuId),family.id+'|'+skuId,onUnauthorized);
 if(result.busy)return <main className="workspace-content"><Busy/></main>;if(result.error)return <main className="workspace-content"><Title title="Sellable item" back={()=>onNavigate(base)}/><Retry error={result.error} reload={result.reload}/></main>;if(!result.data)return <Unavailable onBack={()=>onNavigate(base)}/>;
 const row=result.data,back=()=>onNavigate(path);
 if(mode==='edit')return <SkuEditor key={row.version} props={props} family={family} row={row} onDone={back} onCancel={back} onRefresh={result.reload}/>;
 if(mode==='status')return <StatusForm key={row.version} props={props} row={row} label={row.itemCode} scope={'sku|'+family.id+'|'+row.id} save={p=>productApi.skuStatus(family.id,row.id,p,me.csrfToken)} onDone={back} onCancel={back} onRefresh={result.reload}/>;
 if(mode==='rates'||mode==='cost')return <ProductRates props={props} skuId={row.id} cost={mode==='cost'} onBack={back}/>;
 if(mode==='images')return <ProductImages key={row.version} props={props} sku={row} onDone={back} onCancel={back} onRefresh={result.reload}/>;
 if(mode)return <Unavailable onBack={back}/>;
 return <main className="workspace-content product-content"><Title title={row.itemCode} subtitle={family.name} back={()=>onNavigate(base)} action={<StatusBadge active={row.active}/>}/><section className="workspace-card admin-form product-form"><div className="product-grid"><ReadField label="Item code" value={row.itemCode}/><ReadField label="Barcode" value={row.barcode??'Not configured'}/><ReadField label="Variant" value={variantLabel(row.attributes)}/><ReadField label="New selection" value={row.eligible?'Available':'Unavailable'}/></div><div className="admin-actions">{allowed(me,row.allowedActions,P.edit)&&<button className="primary-button" onClick={()=>onNavigate(path+'/edit')}>Edit variant</button>}{allowed(me,row.allowedActions,P.status)&&<button className="secondary-button" onClick={()=>onNavigate(path+'/status')}>{row.active?'Deactivate':'Activate'}</button>}{can(me,R.view)&&<button className="secondary-button" onClick={()=>onNavigate(path+'/rates')}>Selling prices</button>}{can(me,R.costView)&&<button className="secondary-button" onClick={()=>onNavigate(path+'/cost')}>Purchase cost</button>}{(can(me,P.imageView)||(allowed(me,row.allowedActions,P.edit)&&can(me,P.imageUpload)))&&<button className="secondary-button" onClick={()=>onNavigate(path+'/images')}>Product images</button>}{family.kind==="GOODS"&&can(me,L.context)&&can(me,I.stock)&&<button className="secondary-button" onClick={()=>onNavigate("/inventory/stock/"+row.id)}>View stock</button>}{family.kind==="GOODS"&&row.eligible&&can(me,L.context)&&can(me,I.inward)&&<button className="secondary-button" onClick={()=>onNavigate("/inventory/inward")}>Stock inward</button>}</div></section></main>;
}
export function FamilyRoute({props,id,segments}:{props:Props;id:string;segments:string[]}){
 const {me,onNavigate,onUnauthorized}=props,base=root+'/'+id;
 const result=useLoad(()=>can(me,P.view)?productApi.family(id):Promise.resolve(null),id+'|'+can(me,P.view),onUnauthorized);
 if(!can(me,P.view))return <Unavailable onBack={()=>onNavigate(root)}/>;
 if(result.busy)return <main className="workspace-content"><Busy/></main>;
 if(result.error)return <main className="workspace-content"><Title title="Product details" back={()=>onNavigate(root)}/><Retry error={result.error} reload={result.reload}/></main>;
 if(!result.data)return <Unavailable onBack={()=>onNavigate(root)}/>;
 const row=result.data,back=()=>onNavigate(base);
 if(!segments.length)return <FamilyOverview props={props} row={row}/>;
 if(segments[0]==='edit'&&segments.length===1)return <FamilyForm key={row.version} props={props} row={row} onDone={back} onCancel={back} onRefresh={result.reload}/>;
 if(segments[0]==='status'&&segments.length===1)return <StatusForm key={row.version} props={props} row={row} label={row.name} scope={'family|'+id} save={p=>productApi.familyStatus(id,p,me.csrfToken)} onDone={back} onCancel={back} onRefresh={result.reload}/>;
 if(segments[0]==='skus'){
  if(segments.length===1)return <SkuList props={props} family={row}/>;
  if(segments[1]==='new'&&segments.length===2)return <SkuEditor props={props} family={row} onDone={ref=>onNavigate(base+'/skus/'+ref)} onCancel={()=>onNavigate(base+'/skus')} onRefresh={result.reload}/>;
  if(segments.length<=3&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(segments[1]??''))return <SkuRoute props={props} family={row} skuId={segments[1]!} mode={segments[2]}/>;
 }
 return <Unavailable onBack={back}/>;
}
