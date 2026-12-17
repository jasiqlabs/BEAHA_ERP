import {formInputMessage} from '../../shared/api.ts';
import {useRef,useState} from 'react';
import type {ProductFamilyDetail,ProductSkuView,ProductSkuCreate,ProductSkuPatch,ProductStatus} from '@beaha/contracts';
import {Alert,Busy,Footer,ReadField,Title,Pager,UnknownActions,useLogicalMutation,useUnsavedDraft,confirmDraftLeave,hasLogicalOperation} from '../identity/AdminShared.tsx';
import {RecordActions} from '../identity/RecordActions.tsx';
import type {RecordAction} from '../identity/record-actions.ts';
import {WorkspaceIcon} from '../../shared/WorkspaceIcon.tsx';
import {retailPrice,StockQuantity} from './ProductReadPresentation.tsx';
import {DirectoryTable,StatusBadge} from '../../shared/DirectoryTable.tsx';
import {LoadingLabel} from '../../shared/Loading.tsx';
import {P,productApi,variantLabel,masterKinds} from './product-api.ts';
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
function StatusForm({props,row,label,scope,save,onDone,onCancel,onRefresh,embedded=false}:{props:Props;embedded?:boolean;row:Target;label:string;scope:string;save:(p:ProductStatus)=>Promise<{resultRef:string}>;onDone:()=>void;onCancel:()=>void;onRefresh:()=>void}){
 const Frame=embedded?'section':'main',Actions=embedded?InlineActions:Footer;
 const [confirm,setConfirm]=useState(false),verb=row.active?'Deactivate':'Activate';
 const m=useLogicalMutation<Omit<ProductStatus,'requestKey'>>(P.status,save,onDone,props.onUnauthorized,props.me.user.id,scope,productApi.operation);
 if(!allowed(props.me,row.allowedActions,P.status))return <Unavailable onBack={onCancel}/>;
 return <><Frame className={embedded?"product-inline-section":"workspace-content product-content"}>{embedded?<h2>{verb} {label}</h2>:<Title title={verb+' '+label} back={m.locked?undefined:onCancel}/>}<section className="workspace-card admin-form product-form"><ReadField label="New status" value={row.active?'Inactive':'Active'}/><p>Existing references and history are retained. {row.active?'New selection is unavailable.':'Selection also requires an active family.'}</p><label className="admin-check"><input type="checkbox" checked={confirm} disabled={m.locked} onChange={e=>setConfirm(e.target.checked)}/>I confirm this change.</label></section><Alert value={m.error}/>{m.error?.code==='STALE_RECORD'&&<button className="secondary-button" onClick={onRefresh}>Refresh record</button>}<UnknownActions mutation={m}/></Frame><Actions><button className="secondary-button" disabled={m.locked} onClick={onCancel}>Cancel</button><button className="primary-button" disabled={!confirm||m.locked||m.error?.code==='STALE_RECORD'} onClick={()=>m.submit({active:!row.active,expectedVersion:row.version})}><LoadingLabel active={m.state==='pending'}>{verb}</LoadingLabel></button></Actions></>;
}
function SkuEditor({props,family,row,onDone,onCancel,onRefresh,embedded=false}:{props:Props;embedded?:boolean;family:ProductFamilyDetail;row?:ProductSkuView;onDone:(ref:string)=>void;onCancel:()=>void;onRefresh:()=>void}){
 const Frame=embedded?'section':'main',Actions=embedded?InlineActions:Footer;
 const {me,onUnauthorized}=props,[draft,setDraft]=useState(row?fromSku(row):blankSku()),[error,setError]=useState<string|null>(null);
 const originalDraft=useRef(JSON.stringify(draft));const clearDraft=useUnsavedDraft(JSON.stringify(draft)!==originalDraft.current);
 type Payload=Omit<ProductSkuCreate,'requestKey'>|Omit<ProductSkuPatch,'requestKey'>;
 const m=useLogicalMutation<Payload>(row?P.edit:P.create,p=>row?productApi.patchSku(family.id,row.id,p as ProductSkuPatch,me.csrfToken):productApi.createSku(family.id,p as ProductSkuCreate,me.csrfToken),ref=>{clearDraft();onDone(ref);},onUnauthorized,me.user.id,'sku|'+family.id+'|'+(row?.id??'new'),productApi.operation);
 if(row?!allowed(me,row.allowedActions,P.edit):!can(me,P.create))return <Unavailable onBack={onCancel}/>;
 const stale=m.error?.code==='STALE_RECORD';
 return <><Frame className={embedded?"product-inline-section":"workspace-content product-content"}>{embedded?<h2>{row?"Variant details":"Add variant"}</h2>:<Title title={row?'Edit sellable item':'Add sellable item'} subtitle={family.name} back={m.locked?undefined:onCancel}/>}<form id="sku-form" className="workspace-card admin-form product-form" onSubmit={e=>{e.preventDefault();if(m.locked||stale)return;try{const data=skuPayload(draft);setError(null);if(row){const {active:_active,...fields}=data;m.submit({...fields,expectedVersion:row.version});}else m.submit(data);}catch(e){setError(formInputMessage(e,'Review item details.'));}}}><SkuFields index={0} draft={draft} onChange={s=>{setDraft(s);setError(null);if(!stale)m.clearError();}} disabled={m.locked} error={m.error} showStatus={!row}/></form><Alert value={error?{message:error}:m.error}/>{stale&&<button className="secondary-button" onClick={onRefresh}>Refresh item</button>}<UnknownActions mutation={m}/></Frame><Actions><button className="secondary-button" disabled={m.locked} onClick={onCancel}>Cancel</button><button className="primary-button" type="submit" form="sku-form" disabled={m.locked||stale}><LoadingLabel active={m.state==='pending'}>{embedded?"Save variant":"Save item"}</LoadingLabel></button></Actions></>;
}
function SkuList({props,family}:{props:Props;family:ProductFamilyDetail}){
 const {me,onNavigate,onUnauthorized}=props,pages=useCursor(),result=useLoad(()=>productApi.skus(family.id,{cursor:pages.cursor,limit:25}),family.id+'|'+(pages.cursor??''),onUnauthorized);
 const base=root+'/'+family.id+'/skus';
 return <main className="workspace-content product-content"><Title title="Item variants" subtitle={family.name} back={()=>onNavigate(root+'/'+family.id)} action={can(me,P.create)&&<button className="primary-button" onClick={()=>onNavigate(base+'/new')}>Add variant</button>}/>
 {result.busy?<Busy/>:result.error?<Retry error={result.error} reload={result.reload}/>:result.data?.items.length?<DirectoryTable label="Sellable items" rows={result.data.items} columns={[
 {key:'item',label:'Item code',primary:true,render:r=>r.itemCode},{key:'variant',label:'Variant',render:r=>variantLabel(r.attributes)},{key:'barcode',label:'Barcode',render:r=>r.barcode??'—'},{key:'status',label:'Status',render:r=><StatusBadge active={r.active}/>},{key:'selection',label:'New selection',render:r=>r.eligible?'Available':'Unavailable'},{key:'actions',label:'Actions',render:r=><button className="text-button" onClick={()=>onNavigate(base+'/'+r.id)}>Open</button>}
 ]}><Pager count={result.data.items.length} busy={result.busy} previous={pages.previous} next={!!result.data.nextCursor} onPrevious={pages.back} onNext={()=>result.data?.nextCursor&&pages.next(result.data.nextCursor)}/></DirectoryTable>:<><Empty/>{pages.previous&&<button className="secondary-button" onClick={pages.back}>Previous page</button>}</>}</main>;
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
function LegacyFamilyRoute({props,id,segments}:{props:Props;id:string;segments:string[]}){
 const {me,onNavigate,onUnauthorized}=props,base=root+'/'+id;
 const result=useLoad(()=>can(me,P.view)?productApi.family(id):Promise.resolve(null),id+'|'+can(me,P.view),onUnauthorized);
 if(!can(me,P.view))return <Unavailable onBack={()=>onNavigate(root)}/>;
 if(result.busy)return <main className="workspace-content"><Busy/></main>;
 if(result.error)return <main className="workspace-content"><Title title="Product details" back={()=>onNavigate(root)}/><Retry error={result.error} reload={result.reload}/></main>;
 if(!result.data)return <Unavailable onBack={()=>onNavigate(root)}/>;
 const row=result.data,back=()=>onNavigate(base);
 if(!segments.length)return <Unavailable onBack={back}/>;
 if(segments[0]==='edit'&&segments.length===1)return <FamilyForm key={row.version} props={props} row={row} onDone={back} onCancel={back} onRefresh={result.reload}/>;
 if(segments[0]==='status'&&segments.length===1)return <StatusForm key={row.version} props={props} row={row} label={row.name} scope={'family|'+id} save={p=>productApi.familyStatus(id,p,me.csrfToken)} onDone={back} onCancel={back} onRefresh={result.reload}/>;
 if(segments[0]==='skus'){
  if(segments.length===1)return <SkuList props={props} family={row}/>;
  if(segments[1]==='new'&&segments.length===2)return <SkuEditor props={props} family={row} onDone={ref=>onNavigate(base+'/skus/'+ref)} onCancel={()=>onNavigate(base+'/skus')} onRefresh={result.reload}/>;
  if(segments.length<=3&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(segments[1]??''))return <SkuRoute props={props} family={row} skuId={segments[1]!} mode={segments[2]}/>;
 }
 return <Unavailable onBack={back}/>;
}

function InlineActions({children}:{children:import('react').ReactNode}){return <div className="product-inline-actions">{children}</div>;}
type Panel='details'|'variants'|'pricing'|'images'|'stock'|'new'|'familyStatus'|'skuStatus';
function ItemWorkspace({props,id}:{props:Props;id:string}){
 const {me,onNavigate,onUnauthorized}=props,[panel,setPanel]=useState<Panel>('details'),[selected,setSelected]=useState<string|null>(null),[notice,setNotice]=useState(''),[confirmed,setConfirmed]=useState(''),pages=useCursor();
 const result=useLoad(()=>productApi.family(id),id+'|'+me.policyVersion,onUnauthorized);
 const family=result.data;
 const locationId=can(me,L.context)&&can(me,I.stock)?props.workingLocation?.id:undefined;
 const needsList=!!family&&(!!pages.cursor||!!locationId||can(me,R.view));
 const skuPage=useLoad(()=>needsList?productApi.skus(id,{cursor:pages.cursor,limit:25,locationId}):Promise.resolve(null),JSON.stringify([id,me.policyVersion,pages.cursor,locationId,needsList]),onUnauthorized);
 const listing=needsList?skuPage.data:family?.skus,skuId=selected??listing?.items[0]?.id??null;
 const variantPanel=panel==='variants'||panel==='pricing'||panel==='images'||panel==='stock'||panel==='skuStatus';
 const selectedResult=useLoad(()=>variantPanel&&skuId?productApi.sku(id,skuId):Promise.resolve(null),id+'|'+me.policyVersion+'|'+(variantPanel?skuId??'':'none'),onUnauthorized);
 const sku=selectedResult.data,canRate=can(me,R.view)||can(me,R.costView),canImages=can(me,P.imageView)||can(me,P.edit)&&can(me,P.imageUpload),canStock=can(me,L.context)&&(can(me,I.stock)||can(me,I.inward)||can(me,I.serial));
 function currentPending(){
  const pending=(action:string,scope:string)=>hasLogicalOperation(me.user.id,action,scope);
  if(panel==='details')return pending(P.edit,'family|'+id)||masterKinds.some(k=>pending(P.create,'master|'+k+'|new'));
  if(panel==='familyStatus')return pending(P.status,'family|'+id);
  if(panel==='new')return pending(P.create,'sku|'+id+'|new');
  if(!skuId)return false;
  if(panel==='variants')return pending(P.edit,'sku|'+id+'|'+skuId);
  if(panel==='skuStatus')return pending(P.status,'sku|'+id+'|'+skuId);
  if(panel==='pricing')return pending(R.edit,'rate|'+skuId+'|price')||pending(R.minimum,'rate|'+skuId+'|price')||pending(R.costEdit,'rate|'+skuId+'|cost');
  if(panel==='images')return pending(P.imageUpload,'images|'+skuId);
  return false;
 }
 function maySwitch(){if(currentPending()){setNotice('Resolve the current unconfirmed change before switching sections.');return false;}if(!confirmDraftLeave())return false;setNotice('');setConfirmed('');return true;}
 function change(next:Panel){if(next===panel||!maySwitch())return;if(skuId)setSelected(skuId);setPanel(next);}
 function selectPanel(next:string,nextPanel:Panel){if((next===skuId&&nextPanel===panel)||!maySwitch())return;setSelected(next);setPanel(nextPanel);}
 function saved(message:string){setNotice('');setConfirmed(message);result.reload();selectedResult.reload();skuPage.reload();}
 function back(){if(currentPending()){setNotice('Resolve the current unconfirmed change before leaving.');return;}onNavigate(root);}
 if(!can(me,P.view))return <Unavailable onBack={()=>onNavigate(root)}/>;
 return <main className="workspace-content product-content product-unified-editor enterprise-admin"><Title title={family?.name??'Item workspace'} subtitle="Manage item details, variants, pricing, images and inventory in one place." back={back} action={family&&<div className="product-editor-heading-actions"><StatusBadge active={family.active}/>{listing&&!pages.previous&&!listing.nextCursor&&<span className="product-sellable-count"><WorkspaceIcon name="package"/>Sellable items: {listing.items.length}</span>}{allowed(me,family.allowedActions,P.status)&&<button type="button" className="secondary-button" onClick={()=>change('familyStatus')}>{family.active?'Deactivate item':'Activate item'}</button>}</div>}/>

 <p className="workspace-note">Manage shared information and individual variants. Save the section you are editing.</p>
 {notice&&<Alert value={{message:notice}}/>}{confirmed&&<p className="product-confirmed" role="status">{confirmed}</p>}
 {result.busy?<Busy/>:result.error?<Retry error={result.error} reload={result.reload}/>:family&&<>
 {panel==='details'&&allowed(me,family.allowedActions,P.edit)?<FamilyForm key={family.version} props={props} row={family} embedded onDone={()=>saved('Item details saved.')} onCancel={back} onRefresh={result.reload}/>:<section className="workspace-card admin-form product-form product-shared-summary"><div className="product-editor-section-heading"><h2>Shared item details</h2>{panel!=='details'&&allowed(me,family.allowedActions,P.edit)&&<button type="button" className="secondary-button" onClick={()=>change('details')}>Edit details</button>}</div><div className="product-grid"><ReadField label="Item type" value={family.kind==='GOODS'?'Goods':'Service'}/><ReadField label="Brand" value={family.brandName??'Not selected'}/><ReadField label="Group" value={family.groupName??'Not selected'}/><ReadField label="Category" value={family.categoryName??'Not selected'}/><ReadField label="Base unit" value={family.baseUnitName}/><ReadField label="Serial / IMEI tracking" value={family.serialized?'Yes':'No'}/><ReadField label="HSN" value={family.hsn??'Not configured'}/><ReadField label="Description" value={family.description??'Not entered'}/><ReadField label="Tags" value={family.tags.map(t=>t.name+(t.active?'':' (inactive)')).join(', ')||'Not selected'}/></div><h3>Unit conversions</h3>{family.unitMappings.map(u=><p key={u.unitId}>{u.unitName}: {u.numerator} / {u.denominator}{u.active?'':' · Inactive'}</p>)}</section>}
 {panel==='familyStatus'&&<StatusForm key={family.version} props={props} row={family} label={family.name} scope={'family|'+id} save={p=>productApi.familyStatus(id,p,me.csrfToken)} onDone={()=>{saved('Item status saved.');setPanel('details');}} onCancel={()=>change('details')} onRefresh={result.reload} embedded/>}
 <section className="workspace-card admin-form product-form product-variant-selector product-saved-variant-table"><div className="product-editor-section-heading"><div><h2>Variants (sellable items)</h2><p className="workspace-note">{locationId&&props.workingLocation?'Available stock at '+props.workingLocation.name+'. ':' '}Choose an item to edit its settings.</p></div>{can(me,P.create)&&<button type="button" className="secondary-button" onClick={()=>change('new')}>+ Add variant</button>}</div>
 {needsList&&skuPage.busy?<Busy/>:needsList&&skuPage.error?<Retry error={skuPage.error} reload={skuPage.reload}/>:listing&&listing.items.length?<DirectoryTable label="Item variants" rows={listing.items} columns={[
 {key:'variant',label:'Variant',primary:true,render:s=><button type="button" className="text-button product-draft-select" aria-expanded={variantPanel&&skuId===s.id} aria-controls={variantPanel?'product-saved-variant-editor':undefined} onClick={()=>selectPanel(s.id,'variants')}><WorkspaceIcon name={variantPanel&&skuId===s.id?'chevronDown':'chevron'}/>{Object.keys(s.attributes).length?variantLabel(s.attributes):'Item without variants'}</button>},
 {key:'item',label:'Item code',render:s=>s.itemCode},
 {key:'barcode',label:'Barcode',render:s=>s.barcode??'—'},
 ...(can(me,R.view)?[{key:'price',label:'Selling price',numeric:true,render:(s:ProductSkuView)=>retailPrice(s.sellingPriceMinor)}]:[]),
 ...(can(me,L.context)&&can(me,I.stock)?[{key:'qty',label:'Available qty',numeric:true,render:(s:ProductSkuView)=><StockQuantity qty={locationId?s.availableQty:undefined} unit={family.baseUnitName} service={family.kind==='SERVICE'} inactive={!s.eligible}/>}]:[]),
 {key:'status',label:'Status',render:s=><StatusBadge active={s.active}/>},
 {key:'actions',label:'Actions',render:s=>{const actions:RecordAction[]=[{label:allowed(me,s.allowedActions,P.edit)?'Edit variant':'View variant',path:'variants'}];if(canRate)actions.push({label:'Pricing & tax',path:'pricing'});if(can(me,P.imageView)||allowed(me,s.allowedActions,P.edit)&&can(me,P.imageUpload))actions.push({label:'Product images',path:'images'});if(family.kind==='GOODS'&&canStock)actions.push({label:'Inventory',path:'stock'});if(allowed(me,s.allowedActions,P.status))actions.push({label:s.active?'Deactivate variant':'Activate variant',path:'skuStatus',danger:s.active});return <RecordActions name={s.itemCode} scopeKey={me.policyVersion+'|'+(locationId??'')+'|'+s.id+'|'+s.version} actions={actions} onNavigate={next=>selectPanel(s.id,next as Panel)} onUnauthorized={onUnauthorized}/>;}}
 ]}>{(pages.previous||listing.nextCursor)&&<Pager count={listing.items.length} pageNumber={pages.pageNumber} previous={pages.previous} next={!!listing.nextCursor} busy={skuPage.busy} onPrevious={()=>{if(maySwitch()){setSelected(null);setPanel('details');pages.back();}}} onNext={()=>{if(listing.nextCursor&&maySwitch()){setSelected(null);setPanel('details');pages.next(listing.nextCursor);}}}/>}</DirectoryTable>:<><Empty message="No sellable items on this page"/>{pages.previous&&<button type="button" className="secondary-button" onClick={()=>{if(maySwitch()){setSelected(null);setPanel('details');pages.back();}}}>Previous page</button>}</>}
 </section>
 {panel==='new'&&<SkuEditor props={props} family={family} embedded onDone={ref=>{setSelected(ref);setPanel('variants');saved('Variant saved.');}} onCancel={()=>change('variants')} onRefresh={result.reload}/>}
 {variantPanel&&<section id="product-saved-variant-editor" className="product-editor-variant product-saved-variant-editor">
 <div className="product-editor-variant-head"><strong>{sku?'Variant: '+variantLabel(sku.attributes):'Selected item'}</strong><button type="button" className="text-button" onClick={()=>change('details')}>Close editor</button></div>
 <div className="product-saved-variant-body">
 {selectedResult.busy?<Busy/>:selectedResult.error?<Retry error={selectedResult.error} reload={selectedResult.reload}/>:sku&&<>
 <div className="product-variant-summary"><strong>{sku.itemCode} · {variantLabel(sku.attributes)}</strong><StatusBadge active={sku.active}/><span>{sku.eligible?'Available for new selection':'Unavailable for new selection'}</span></div>
 <nav className="product-workspace-tabs" aria-label="Selected variant settings"><button type="button" className="secondary-button" aria-pressed={panel==='variants'} onClick={()=>change('variants')}>Item identification</button>{canRate&&<button type="button" className="secondary-button" aria-pressed={panel==='pricing'} onClick={()=>change('pricing')}>Pricing &amp; tax</button>}{(can(me,P.imageView)||allowed(me,sku.allowedActions,P.edit)&&can(me,P.imageUpload))&&<button type="button" className="secondary-button" aria-pressed={panel==='images'} onClick={()=>change('images')}>Images</button>}{family.kind==='GOODS'&&canStock&&<button type="button" className="secondary-button" aria-pressed={panel==='stock'} onClick={()=>change('stock')}>Inventory</button>}</nav>
 {panel==='variants'&&<>{allowed(me,sku.allowedActions,P.edit)?<SkuEditor key={sku.id+'|'+sku.version} props={props} family={family} row={sku} embedded onDone={()=>saved('Variant details saved.')} onCancel={()=>change('details')} onRefresh={selectedResult.reload}/>:<section className="workspace-card admin-form product-form"><ReadField label="Barcode" value={sku.barcode??'Not assigned'}/></section>}{allowed(me,sku.allowedActions,P.status)&&<button type="button" className="secondary-button" onClick={()=>change('skuStatus')}>{sku.active?'Deactivate variant':'Activate variant'}</button>}</>}
 {panel==='skuStatus'&&<StatusForm key={sku.id+'|'+sku.version} props={props} row={sku} label={sku.itemCode} scope={'sku|'+id+'|'+sku.id} save={p=>productApi.skuStatus(id,sku.id,p,me.csrfToken)} onDone={()=>{saved('Variant status saved.');setPanel('variants');}} onCancel={()=>change('variants')} onRefresh={selectedResult.reload} embedded/>}
 {panel==='pricing'&&canRate&&<ProductRates key={sku.id} props={props} skuId={sku.id} cost={false} combined embedded onBack={()=>change('variants')} onSaved={skuPage.reload}/>}
 {panel==='images'&&canImages&&(can(me,P.imageView)||allowed(me,sku.allowedActions,P.edit)&&can(me,P.imageUpload))&&<ProductImages key={sku.id+'|'+sku.version} props={props} sku={sku} embedded onDone={()=>saved('Images saved.')} onCancel={()=>change('variants')} onRefresh={selectedResult.reload}/>}
 {panel==='stock'&&family.kind==='GOODS'&&canStock&&<section className="workspace-card admin-form product-form"><h2>Inventory</h2><p className="product-tracking-info">Stock at your authorized working location. Receive or view physical units using the inventory actions below.</p><div className="admin-actions">{can(me,I.stock)&&<button className="secondary-button" onClick={()=>onNavigate('/inventory/stock/'+sku.id)}>View stock</button>}{sku.eligible&&can(me,I.inward)&&<button className="secondary-button" onClick={()=>onNavigate('/inventory/inward')}>Stock inward</button>}{sku.eligible&&can(me,I.serial)&&family.serialized&&<button className="secondary-button" onClick={()=>onNavigate('/inventory/serials')}>Serial / IMEI portal</button>}</div></section>}
 </>}</div></section>}
 </>}
 </main>;
}
export function FamilyRoute({props,id,segments}:{props:Props;id:string;segments:string[]}){
 if(!segments.length||(segments.length===1&&segments[0]==='edit'&&can(props.me,P.edit)))return <ItemWorkspace key={id} props={props} id={id}/>;
 return <LegacyFamilyRoute props={props} id={id} segments={segments}/>;
}
