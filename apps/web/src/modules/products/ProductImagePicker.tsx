import {useEffect,useId,useState} from 'react';
import type {ImageStage} from './item-setup-plan.ts';
import {WorkspaceIcon} from '../../shared/WorkspaceIcon.tsx';
import {canAppendProductImages,moveProductImage} from './product-image-selection.ts';

/** Existing limits, shared by initial setup and saved variant image editing. */
export function ProductImagePicker({count,disabled,onFiles}:{count:number;disabled:boolean;onFiles:(files:File[])=>void}){
 const id=useId(),[error,setError]=useState(''),[drag,setDrag]=useState(false);
 const locked=disabled||count>=6;
 function accept(files:File[]){setDrag(false);if(locked||!files.length)return;
  if(!canAppendProductImages(count,files)){setError('Select up to six JPEG or PNG images, 5 MB each.');return;}
  setError('');onFiles(files);
 }
 return <div className="product-image-picker"><label className={'product-upload-zone'+(drag?' product-upload-hover':'')+(locked?' product-upload-disabled':'')} htmlFor={id} onDragOver={e=>{e.preventDefault();if(!locked)setDrag(true);}} onDragLeave={()=>setDrag(false)} onDrop={e=>{e.preventDefault();accept(Array.from(e.dataTransfer.files));}}>
 <WorkspaceIcon name="file"/><strong>{count>=6?'Image limit reached':'Add images'}</strong><span>{count>=6?'Remove an image to add another.':'Drop files here or browse'}</span><small>JPEG or PNG · 5 MB each · {count} / 6</small><input id={id} type="file" accept="image/jpeg,image/png" multiple disabled={locked} onChange={e=>{const files=Array.from(e.currentTarget.files??[]);e.currentTarget.value='';accept(files);}}/>
 </label>{error&&<p className="admin-alert" role="alert">{error}</p>}</div>;
}
export function LocalProductImage({file}:{file:File}){
 const [preview,setPreview]=useState<{file:File;url:string}|null>(null),[failed,setFailed]=useState(false);
 useEffect(()=>{const url=URL.createObjectURL(file);setPreview({file,url});setFailed(false);return()=>URL.revokeObjectURL(url);},[file]);
 return <div className="product-image-preview">{preview?.file===file&&!failed?<img src={preview.url} alt="Selected product image" onError={()=>setFailed(true)}/>:<span>{failed?'Preview unavailable':'Loading preview…'}</span>}</div>;
}
export function DraftProductImages({files,disabled,onChange,uploaded,uploading=false,uploadNotice='',uploadProgress,onRetry}:{files:File[];disabled:boolean;onChange:(files:File[])=>void;uploaded?:ReadonlyMap<File,ImageStage>;uploading?:boolean;uploadNotice?:string;uploadProgress?:{done:number;total:number};onRetry?:()=>void}){
 const ready=(file:File)=>{const stage=uploaded?.get(file);return !!stage&&Date.parse(stage.expiresAt)>Date.now();};
 const pending=!!uploaded&&files.some(f=>!ready(f));
 function move(index:number,to:number){if(disabled||to<0||to>=files.length)return;onChange(moveProductImage(files,index,to));}
 return <div className="product-image-editor"><div className="product-image-heading"><h4>Images <small>(optional)</small></h4><span>{files.length} / 6</span></div><p className="workspace-note">Uploads start when files are selected. The first image is the cover.</p>
 <div className="product-editor-image-grid">{files.map((file,i)=><article className="product-image-card" key={i}><LocalProductImage file={file}/><strong>{i===0?'Cover image':'Image '+(i+1)}</strong><small className="product-image-name" title={file.name}>{file.name}</small>{uploaded&&<small className={ready(file)?"product-upload-ready":"workspace-note"}>{ready(file)?"Uploaded · ready to save":uploading?"Uploading…":"Upload required"}</small>}<div className="product-image-actions"><button type="button" className="secondary-button" aria-label={'Move image '+(i+1)+' up'} disabled={disabled||i===0} onClick={()=>move(i,i-1)}>↑</button><button type="button" className="secondary-button" aria-label={'Move image '+(i+1)+' down'} disabled={disabled||i===files.length-1} onClick={()=>move(i,i+1)}>↓</button><button type="button" className="text-button" disabled={disabled} aria-label={'Remove image '+(i+1)} onClick={()=>onChange(files.filter((_,j)=>i!==j))}>Remove</button></div></article>)}
 {files.length<6&&<ProductImagePicker count={files.length} disabled={disabled} onFiles={next=>onChange([...files,...next])}/>}</div>{uploading&&uploadProgress&&<div className="product-upload-progress" role="status"><span>Uploading {uploadProgress.done} of {uploadProgress.total} images…</span><progress aria-label="Image upload progress" max={uploadProgress.total||1} value={uploadProgress.done}/></div>}{pending&&!uploading&&<div className="product-upload-retry"><p role="alert">{uploadNotice||'An image needs to be uploaded or refreshed before saving.'}</p><button type="button" className="secondary-button" disabled={disabled} onClick={onRetry}>Retry upload</button></div>}</div>;
}
