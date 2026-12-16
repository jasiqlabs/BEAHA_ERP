import {useEffect,useRef,useState} from 'react';
import type {ProductImageLinks,ProductSkuView,ProductImageView} from '@beaha/contracts';
import {Alert,Busy,Footer,Title,UnknownActions,notice,useLogicalMutation,useUnsavedDraft} from '../identity/AdminShared.tsx';
import type {Notice} from '../identity/AdminShared.tsx';
import {LoadingLabel} from '../../shared/Loading.tsx';
import {ProductImagePicker} from './ProductImagePicker.tsx';
import {P,productApi,validProductImage} from './product-api.ts';
import {allowed,can,useLoad,Retry,Unavailable} from './ProductShared.tsx';
import type {Props} from './ProductShared.tsx';
type Item={id:string;source:'existing'|'stage';file?:File;expiresAt?:string};
function Preview({item,skuId,canView,onUnauthorized}:{item:Item;skuId:string;canView:boolean;onUnauthorized:()=>void}){
 const [url,setUrl]=useState<string|null>(null),[error,setError]=useState(false),[revision,setRevision]=useState(0);
 useEffect(()=>{let live=true,objectUrl:string|undefined;const abort=new AbortController();setUrl(null);setError(false);
  const show=(blob:Blob)=>{if(!live)return;objectUrl=URL.createObjectURL(blob);setUrl(objectUrl);};
  if(item.file)show(item.file);else if(canView)void productApi.image(skuId,item.id,abort.signal).then(show).catch(e=>{if(live){setError(true);if(notice(e).status===401)onUnauthorized();}});
  return()=>{live=false;abort.abort();if(objectUrl)URL.revokeObjectURL(objectUrl);};
 },[item.id,item.file,skuId,canView,revision]);
 return <div className="product-image-preview">{url?<img src={url} alt="Product image preview" onError={()=>{setError(true);setUrl(null);}}/>:error?<><span>Image unavailable</span><button className="text-button" type="button" onClick={()=>setRevision(n=>n+1)}>Retry preview</button></>:<span>{canView||item.file?'Loading preview…':'Preview requires image-view access'}</span>}</div>;
}
function move<T>(items:T[],from:number,to:number){const next=[...items],item=next[from];if(!item||to<0||to>=next.length)return next;next.splice(from,1);next.splice(to,0,item);return next;}
function ImageEditor({props,sku,initial,onDone,onCancel,onRefresh,embedded=false}:{props:Props;sku:ProductSkuView;initial:ProductImageView[];embedded?:boolean;onDone:()=>void;onCancel:()=>void;onRefresh:()=>void}){
 const Frame=embedded?'section':'main',Actions=embedded?InlineActions:Footer;
 const {me,onUnauthorized}=props,canView=can(me,P.imageView),edit=allowed(me,sku.allowedActions,P.edit)&&can(me,P.imageUpload);
 const [items,setItems]=useState<Item[]>(()=>initial.map(i=>({id:i.id,source:'existing'}))),[uploading,setUploading]=useState(false),[uploadError,setUploadError]=useState<Notice|null>(null),[progress,setProgress]=useState({done:0,total:0});
 const alive=useRef(true),inFlight=useRef(false);useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
 const clearDraft=useUnsavedDraft(edit&&(uploading||items.length!==initial.length||items.some((item,index)=>item.source==='stage'||item.id!==initial[index]?.id)));
 const m=useLogicalMutation<Omit<ProductImageLinks,'requestKey'>>(P.imageUpload,p=>productApi.linkImages(sku.id,p,me.csrfToken),()=>{clearDraft();onDone();},onUnauthorized,me.user.id,'images|'+sku.id,productApi.operation);
 const stale=m.error?.code==='STALE_RECORD',locked=m.locked||uploading||!edit||stale;
 async function stage(files:File[]){
  if(inFlight.current||locked||!files.length)return;setUploadError(null);
  if(files.length+items.length>6||files.some(f=>!validProductImage(f))){setUploadError({message:'Select up to six JPEG or PNG images, 5 MB each.'});return;}
  inFlight.current=true;setUploading(true);let done=0;setProgress({done,total:files.length});
  try{for(const file of files){if(!alive.current)return;const staged=await productApi.stage(file,me.csrfToken);done++;if(alive.current){setItems(old=>[...old,{id:staged.stageId,source:'stage',file,expiresAt:staged.expiresAt}]);setProgress({done,total:files.length});}}}
  catch(e){if(alive.current){const n=notice(e);setUploadError({...n,message:(done?'Uploaded '+done+' of '+files.length+' selected images. Select the remaining files to retry. ':'')+n.message});if(n.status===401)onUnauthorized();}}
  finally{inFlight.current=false;if(alive.current)setUploading(false);}
 }
 function save(){
  if(locked||stale)return;setUploadError(null);
  if(items.some(i=>i.expiresAt&&Date.parse(i.expiresAt)<=Date.now())){setUploadError({message:'A staged image expired. Remove it and upload again.'});return;}
  m.submit({existingOwnedRefs:items.filter(i=>i.source==='existing').map(i=>i.id),stageIds:items.filter(i=>i.source==='stage').map(i=>i.id),expectedVersion:sku.version});
 }
 return <><Frame className={embedded?"product-inline-section":"workspace-content product-content"}>{embedded?<h2>Product images</h2>:<Title title="Product images" subtitle={sku.itemCode} back={m.locked||uploading?undefined:onCancel}/>}<section className="workspace-card admin-form product-form"><p>Up to six images, JPEG or PNG, 5 MB each. Saved images are private. New uploads follow saved images until the first save; after saving, all saved images can be reordered.</p>
 {items.length?<div className="product-images product-editor-image-grid">{items.map((item,index)=><article className="product-image-card" key={item.id}><Preview item={item} skuId={sku.id} canView={canView} onUnauthorized={onUnauthorized}/><strong>{index===0?'Cover image':'Image '+(index+1)}</strong><span className="workspace-note">{item.source==='stage'?'Ready to bind':'Saved image'}</span>{edit&&<div className="product-row-actions"><button type="button" className="secondary-button" aria-label={'Move image '+(index+1)+' up'} disabled={locked||index===0||items[index-1]?.source!==item.source} onClick={()=>setItems(old=>move(old,index,index-1))}>Move up</button><button type="button" className="secondary-button" aria-label={'Move image '+(index+1)+' down'} disabled={locked||index===items.length-1||items[index+1]?.source!==item.source} onClick={()=>setItems(old=>move(old,index,index+1))}>Move down</button><button type="button" className="text-button" aria-label={'Remove image '+(index+1)} disabled={locked} onClick={()=>{setItems(old=>old.filter(i=>i.id!==item.id));setUploadError(null);m.clearError();}}>Remove</button></div>}</article>)}</div>:<p>No saved product images.</p>}
 {edit&&items.length<6&&<ProductImagePicker count={items.length} disabled={locked||stale} onFiles={files=>void stage(files)}/>}
 {uploading&&<div role="status"><p>Uploading images: {progress.done} of {progress.total}</p><progress aria-label="Image upload progress" max={progress.total||1} value={progress.done}/></div>}</section><Alert value={uploadError??m.error}/>{stale&&<button type="button" className="secondary-button" onClick={onRefresh}>Refresh item before retrying</button>}<UnknownActions mutation={m}/></Frame>
 {edit&&<Actions><button className="secondary-button" disabled={m.locked||uploading} onClick={onCancel}>Cancel</button><button className="primary-button" disabled={locked||stale} onClick={save}><LoadingLabel active={m.state==='pending'}>Save images</LoadingLabel></button></Actions>}</>;
}
function InlineActions({children}:{children:import('react').ReactNode}){return <div className="product-inline-actions">{children}</div>;}
export function ProductImages({props,sku,onDone,onCancel,onRefresh,embedded=false}:{props:Props;sku:ProductSkuView;embedded?:boolean;onDone:()=>void;onCancel:()=>void;onRefresh:()=>void}){
 const permit=can(props.me,P.imageView)||(allowed(props.me,sku.allowedActions,P.edit)&&can(props.me,P.imageUpload));
 const result=useLoad(()=>permit?productApi.images(sku.id):Promise.resolve({items:[]}),sku.id+'|'+sku.version+'|'+permit,props.onUnauthorized);
 if(!permit)return <Unavailable onBack={onCancel}/>;
 if(result.busy)return embedded?<Busy/>:<main className="workspace-content"><Busy/></main>;
 if(result.error)return embedded?<Retry error={result.error} reload={result.reload}/>:<main className="workspace-content"><Title title="Product images" back={onCancel}/><Retry error={result.error} reload={result.reload}/></main>;
 return <ImageEditor props={props} sku={sku} embedded={embedded} initial={result.data?.items??[]} onDone={onDone} onCancel={onCancel} onRefresh={onRefresh}/>;
}
