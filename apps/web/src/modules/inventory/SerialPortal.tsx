import {RecordActions} from '../identity/RecordActions.tsx';
import {PageSummaryCards} from '../../shared/DirectorySummary.tsx';
import {DirectoryTable,DirectoryRecordName} from '../../shared/DirectoryTable.tsx';
import {useDebouncedSearch} from '../../shared/use-debounced-search.ts';
import {useViewPreference} from '../../shared/view-preferences.tsx';
import {useEffect,useRef,useState} from 'react';
import type {InventorySerialUnit,InventoryPhotoReplace,InventoryMovementView} from '@beaha/contracts';
import {DirectoryEmpty,DirectoryReadError,Alert,Busy,Field,Pager,Title,UnknownActions,notice,useLogicalMutation,useUnsavedDraft,confirmDraftDiscard} from '../identity/AdminShared.tsx';
import type {Notice} from '../identity/AdminShared.tsx';
import {inventoryApi,I} from './inventory-api.ts';
import {has,usePage} from './inventory-ui.ts';
import type {Scope} from './inventory-ui.ts';
function History({scope,unit}:{scope:Scope;unit:InventorySerialUnit}){
 const [pages,setPages]=useState<(string|null)[]>([null]),[rev,setRev]=useState(0),cursor=pages.at(-1)??null;
 const result=usePage<InventoryMovementView>(JSON.stringify([scope.location.id,unit.unitRef,cursor,rev]),()=>inventoryApi.movements(scope.location.id,cursor,undefined,undefined,undefined,unit.unitRef),scope.onUnauthorized);
 return <section className="workspace-card inv-detail"><h2>Unit movement history</h2><button className="secondary-button" onClick={()=>setRev(n=>n+1)}>Refresh history</button>{!result?<Busy/>:result.error?<Alert value={result.error}/>:result.data?<>{result.data.items.length?result.data.items.map((r,i)=><article className="inv-movement" key={r.businessRef+'-'+i}><div><strong>{r.businessRef}</strong><small>{r.locationName} · {new Date(r.at).toLocaleString('en-IN')}</small></div><div>{r.availableDelta} · {r.stateLabel??'Stock movement'}</div><p>{r.reason}</p></article>):<p>No permitted movements found.</p>}<Pager count={result.data.items.length} pageNumber={pages.length} previous={pages.length>1} next={!!result.data.nextCursor} busy={false} onPrevious={()=>setPages(p=>p.slice(0,-1))} onNext={()=>{const n=result.data?.nextCursor;if(n)setPages(p=>[...p,n]);}}/></>:null}</section>;
}
function PhotoEditor({scope,unit,reload,confirmed}:{scope:Scope;unit:InventorySerialUnit;reload:()=>void;confirmed:()=>void}){
 const [stage,setStage]=useState<{id:string;expiresAt:string;url:string}|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState<Notice|null>(null);
 const mounted=useRef(true),lock=useRef(false);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
 useEffect(()=>()=>{if(stage)URL.revokeObjectURL(stage.url);},[stage]);
 const clearDraft=useUnsavedDraft(!!stage||busy);
 const mutation=useLogicalMutation<Omit<InventoryPhotoReplace,'requestKey'>>(I.photoEdit,p=>inventoryApi.replacePhoto(scope.location.id,unit.unitRef,p,scope.me.csrfToken),()=>{clearDraft();setStage(null);confirmed();},scope.onUnauthorized,scope.me.user.id,scope.location.id+'|'+unit.unitRef,inventoryApi.operation);
 async function upload(file:File){if(lock.current||mutation.locked)return;lock.current=true;setBusy(true);setError(null);try{const r=await inventoryApi.stage(scope.location.id,file,scope.me.csrfToken);if(mounted.current)setStage({id:r.stageId,expiresAt:r.expiresAt,url:URL.createObjectURL(file)});}catch(e){if(mounted.current){const n=notice(e);setError(n);if(n.status===401)scope.onUnauthorized();}}finally{lock.current=false;if(mounted.current)setBusy(false);}}
 return <section className="workspace-card inv-detail"><h2>Replace private photo</h2><p>Choose a JPEG or PNG up to 5 MB. The existing photo stays unchanged until confirmation.</p><Field id="serial-photo" label="New unit photo"><input id="serial-photo" type="file" accept="image/jpeg,image/png" disabled={busy||mutation.locked} onChange={e=>{const f=e.target.files?.[0];if(f)void upload(f);e.target.value='';}}/></Field>{stage&&<><img className="inv-serial-photo" src={stage.url} alt="New photo preview"/><small>Upload expires at {new Date(stage.expiresAt).toLocaleTimeString('en-IN')}.</small></>}<Alert value={error??mutation.error}/><div className="admin-actions"><button className="primary-button" disabled={!stage||busy||mutation.locked} onClick={()=>{if(stage)mutation.submit({stageId:stage.id,expectedVersion:unit.version});}}>Save photo</button><button className="secondary-button" disabled={busy||mutation.locked} onClick={()=>{if(!confirmDraftDiscard(!!stage))return;clearDraft();setStage(null);setError(null);mutation.clearError();reload();}}>Reload current unit</button></div><UnknownActions mutation={mutation}/></section>;
}
function PrivatePhoto({scope,unit}:{scope:Scope;unit:InventorySerialUnit}){
 const [photo,setPhoto]=useState<{url:string;error:boolean}>({url:'',error:false});
 useEffect(()=>{let live=true,url='';const abort=new AbortController();setPhoto({url:'',error:false});
 void inventoryApi.photo(scope.location.id,unit.unitRef,abort.signal).then(blob=>{if(live){url=URL.createObjectURL(blob);setPhoto({url,error:false});}}).catch(e=>{if(live){setPhoto({url:'',error:true});if(notice(e).status===401)scope.onUnauthorized();}});
 return()=>{live=false;abort.abort();if(url)URL.revokeObjectURL(url);};
 },[scope.location.id,unit.unitRef,unit.version]);
 return photo.error?<p>Private photo unavailable. Reload to try again.</p>:photo.url?<img className="inv-serial-photo" src={photo.url} alt="Current private unit photo"/>:<Busy message="Loading private photo…"/>;
}
function Detail({scope,unitRef}:{scope:Scope;unitRef:string}){
 const [rev,setRev]=useState(0),[confirmed,setConfirmed]=useState(false);
 const result=usePage<InventorySerialUnit>(JSON.stringify([scope.location.id,scope.me.policyVersion,unitRef,rev]),async()=>({items:[await inventoryApi.serial(scope.location.id,unitRef)],nextCursor:null}),scope.onUnauthorized),u=result?.data?.items[0];
 function reload(){setConfirmed(false);setRev(n=>n+1);}
 return <><Title title="Serial unit detail" subtitle={scope.location.name} back={()=>scope.onNavigate('/inventory/serials')}/>{!result?<Busy/>:result.error?<><Alert value={result.error}/><button className="secondary-button" onClick={reload}>Reload</button></>:u?<><section className="workspace-card inv-detail"><h2>{u.productLabel}</h2><strong>{u.stateLabel}</strong><p>Serial: {u.serialDisplay}</p><p>IMEI: {u.imeis.length?u.imeis.join(' · '):'Not assigned'}</p><p>Location: {u.locationLabel}</p>{u.photoAvailable&&u.allowedActions.includes(I.photoView)&&has(scope.me,I.photoView)&&<PrivatePhoto key={rev} scope={scope} unit={u}/>}{confirmed&&<p role="status">Photo replacement confirmed. Current unit refreshed.</p>}<button className="secondary-button" onClick={reload}>Reload unit</button></section>{u.allowedActions.includes(I.photoEdit)&&has(scope.me,I.photoEdit)&&has(scope.me,I.photo)&&<PhotoEditor scope={scope} unit={u} reload={reload} confirmed={()=>{setConfirmed(true);setRev(n=>n+1);}}/>} {u.allowedActions.includes(I.movements)&&has(scope.me,I.movements)&&<History scope={scope} unit={u}/>}</>:null}</>;
}
export function SerialPortal({scope,unitRef}:{scope:Scope;unitRef?:string}){
 const [search,setSearch]=useViewPreference('serials:search',()=>''),[filter,setFilter]=useViewPreference('serials:filter',()=>''),[pages,setPages]=useState<(string|null)[]>([null]),[rev,setRev]=useState(0),cursor=pages.at(-1)??null;
 const result=usePage<InventorySerialUnit>(JSON.stringify([scope.location.id,scope.me.policyVersion,filter,cursor,rev,unitRef]),()=>unitRef?Promise.resolve({items:[],nextCursor:null}):inventoryApi.serials(scope.location.id,filter,cursor),scope.onUnauthorized);
 useDebouncedSearch(search,filter,value=>{setFilter(value);setPages([null]);},!unitRef&&has(scope.me,I.lookup));
 if(unitRef)return <Detail scope={scope} unitRef={unitRef}/>;
 return <><PageSummaryCards busy={!result} available={!!result?.data} label="Physical units on this page" cards={[{key:'shown',label:'Units shown',value:result?.data?.items.length,icon:'package',tone:'primary'},{key:'imei',label:'With IMEI',value:result?.data?.items.filter(u=>u.imeis.length>0).length,icon:'search',tone:'success'},{key:'noimei',label:'Without IMEI',value:result?.data?.items.filter(u=>u.imeis.length===0).length,icon:'box',tone:'neutral'}]}/>{has(scope.me,I.lookup)&&<form className="enterprise-filter-panel" onSubmit={e=>{e.preventDefault();setFilter(search.trim());setPages([null]);setRev(n=>n+1);}}><div className="enterprise-filter-grid"><Field label="Serial / IMEI search" id="serial-directory-search"><input id="serial-directory-search" className="admin-input" aria-label="Search serial, IMEI or barcode" placeholder="Serial, IMEI or barcode" value={search} maxLength={120} onChange={e=>setSearch(e.target.value)}/></Field></div><div className="enterprise-filter-footer"><small>Search permitted physical units.</small><div><button type="button" className="secondary-button" onClick={()=>{setSearch('');setFilter('');setPages([null]);setRev(n=>n+1);}}>Reset</button><button type="button" className="secondary-button" onClick={()=>setRev(n=>n+1)}>Refresh</button></div></div></form>}{!has(scope.me,I.lookup)&&<button type="button" className="secondary-button" onClick={()=>setRev(n=>n+1)}>Refresh</button>}{!result?<Busy message="Loading serial units…"/>:result.error?<DirectoryReadError error={result.error} onRetry={()=>setRev(n=>n+1)}/>:result.data?<>{result.data.items.length?<><p className="workspace-note">Choose the physical unit to inspect. A barcode can match multiple units.</p><DirectoryTable label="Serial units" rows={result.data.items.map(u=>({...u,id:u.unitRef}))} columns={[
 {key:'product',label:'Item',primary:true,render:u=><DirectoryRecordName name={u.productLabel} onOpen={()=>scope.onNavigate('/inventory/serials/'+u.unitRef)}/>},
 {key:'serial',label:'Serial number',render:u=>u.serialDisplay},
 {key:'imeis',label:'IMEI',render:u=>u.imeis.join(' · ')||'Not assigned'},
 {key:'location',label:'Location',render:u=>u.locationLabel},
 {key:'status',label:'Status',render:u=>u.stateLabel},
 {key:'actions',label:'Actions',render:u=><RecordActions name={u.serialDisplay} scopeKey={scope.location.id+'|'+scope.me.policyVersion+'|'+u.unitRef} actions={[{label:'View physical unit',path:'/inventory/serials/'+u.unitRef}]} onNavigate={scope.onNavigate} onUnauthorized={scope.onUnauthorized}/>}
 ]}/></>:<DirectoryEmpty title="No permitted serial units found"><p>Check the identifier or working location.</p></DirectoryEmpty>}<Pager count={result.data.items.length} pageNumber={pages.length} previous={pages.length>1} next={!!result.data.nextCursor} busy={false} onPrevious={()=>setPages(p=>p.slice(0,-1))} onNext={()=>{const n=result.data?.nextCursor;if(n)setPages(p=>[...p,n]);}}/></>:null}</>;
}
