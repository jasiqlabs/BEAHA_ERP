import {useEffect,useRef,useState} from 'react';
import {WorkspaceIcon} from '../../shared/WorkspaceIcon.tsx';
import {RecordStatusBadge} from '../../shared/DirectoryTable.tsx';
import {notice} from '../identity/AdminShared.tsx';
import {productApi} from './product-api.ts';

/** Exact minor-unit formatting without floating point conversion. */
export function retailPrice(value:string|null|undefined){
 if(value===undefined)return 'Price restricted';
 if(value===null)return 'Not configured';
 const n=BigInt(value);return '₹'+new Intl.NumberFormat('en-IN').format(n/100n)+'.'+String(n%100n).padStart(2,'0');
}
export function StockQuantity({qty,unit,service=false,inactive=false}:{qty?:string;unit:string;service?:boolean;inactive?:boolean}){
 if(service)return <span className="directory-secondary">Not applicable</span>;
 if(inactive)return <span className="directory-secondary">Not available for sale</span>;
 if(qty===undefined)return <span className="directory-secondary">Unavailable</span>;
 const zero=/^0(?:\.0+)?$/.test(qty);
 return <span className="product-quantity"><strong>{qty} {unit}</strong><RecordStatusBadge label={zero?'Out of stock':'In stock'} tone={zero?'danger':'success'}/></span>;
}
/** Private saved image bytes only. Visible cards request one cover each; no per-card
 * metadata request, public URL or persistent browser cache. Revoke on unmount/change. */
export function ProductReadImage({skuId,imageRef,name,authorized,onUnauthorized,eager=false,retry=true}:{skuId:string;imageRef?:string;name:string;authorized:boolean;onUnauthorized:()=>void;eager?:boolean;retry?:boolean}){
 const frame=useRef<HTMLDivElement>(null),[visible,setVisible]=useState(eager),[revision,setRevision]=useState(0),[result,setResult]=useState<{key:string;url?:string;failed?:boolean}|null>(null);
 const key=skuId+'|'+(imageRef??'')+'|'+revision;
 useEffect(()=>{if(eager||typeof IntersectionObserver==='undefined'){setVisible(true);return;}const element=frame.current;if(!element)return;const observer=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting)){setVisible(true);observer.disconnect();}},{rootMargin:'120px'});observer.observe(element);return()=>observer.disconnect();},[eager]);
 useEffect(()=>{if(!authorized||!imageRef||!visible)return;let live=true,url:string|undefined;const controller=new AbortController();
 void productApi.image(skuId,imageRef,controller.signal).then(blob=>{if(live){url=URL.createObjectURL(blob);setResult({key,url});}}).catch(e=>{if(live){setResult({key,failed:true});if(notice(e).status===401)onUnauthorized();}});
 return()=>{live=false;controller.abort();if(url)URL.revokeObjectURL(url);};
 },[key,skuId,imageRef,authorized,visible]);
 const state=authorized&&result?.key===key?result:null;
 return <div ref={frame} className="product-read-image">{state?.url?<img src={state.url} alt={name} decoding="async" onError={()=>setResult({key,failed:true})}/>:<div className="product-read-placeholder"><WorkspaceIcon name="box"/><span>{!authorized?'Image unavailable with current access':!imageRef?'No product image':state?.failed?'Image unavailable':visible?'Loading image…':'Product image'}</span>{retry&&state?.failed&&<button type="button" className="text-button" onClick={()=>setRevision(n=>n+1)}>Retry image</button>}</div>}</div>;
}
