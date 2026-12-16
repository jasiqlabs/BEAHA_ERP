import {useEffect,useRef,useState} from 'react';
import type {ProductImageLinks,ProductRatePatch,ProductSkuView} from '@beaha/contracts';
import {Alert,UnknownActions,notice,useLogicalMutation,useUnsavedDraft} from '../identity/AdminShared.tsx';
import type {Notice} from '../identity/AdminShared.tsx';
import {FormInputFault,RequestFault,formInputMessage} from '../../shared/api.ts';
import {productApi,P} from './product-api.ts';
import {pricingApi,R} from './pricing-api.ts';
import {allowed,can,useLoad,Retry} from './ProductShared.tsx';
import type {Props} from './ProductShared.tsx';
import {hasSetup,initialRateAction,resolveInitialTargets,setupGrants} from './item-setup-plan.ts';
import type {InitialSetup,SetupPlan} from './item-setup-plan.ts';
type Target={plan:SetupPlan;sku:ProductSkuView};
type Stage={stageId:string;expiresAt:string};
type OperationProps={props:Props;target:Target;onDone:()=>void;onLeave:()=>void};
async function targets(id:string,plans:SetupPlan[]){
 const family=await productApi.family(id),rows=[...family.skus.items];
 let cursor=family.skus.nextCursor;
 // Bounded by the submitted family size; concurrent added items cannot cause unbounded discovery.
 const limit=Math.ceil(plans.length/25)+1;
 for(let i=0;cursor&&i<limit;i++){const page=await productApi.skus(id,{cursor,limit:25});rows.push(...page.items);cursor=page.nextCursor;}
 try{return resolveInitialTargets(plans,rows);}catch(e){if(e instanceof FormInputFault)throw new RequestFault(409,{code:'STALE_RECORD',message:formInputMessage(e,'Review the saved item details.')});throw e;}
}
function RateOperation({props,target,onDone,onLeave}:{props:Props;target:Target;onDone:()=>void;onLeave:()=>void}){
 const {me,onUnauthorized}=props,{sku,plan}=target,action=initialRateAction(plan.rate);
 const current=useLoad(()=>pricingApi.rate(sku.id,me.deliveredActions),sku.id+'|'+me.policyVersion,onUnauthorized);
 const started=useRef(false);
 const mutation=useLogicalMutation<Omit<ProductRatePatch,'requestKey'>>(action,p=>pricingApi.saveRate(sku.id,p,me.csrfToken),onDone,onUnauthorized,me.user.id,'rate|'+sku.id+'|'+(action===R.costEdit?'cost':'price'),async(key,a)=>{const receipt=await pricingApi.operation(key,a);if(receipt.resultRef!==sku.id)throw new FormInputFault('The change could not be confirmed for this item.');return receipt;});
 const grants=setupGrants(me.deliveredActions),row=current.data,permitted=!!row&&Object.keys(plan.rate).every(k=>k==='purchaseMinor'?grants.cost&&allowed(me,row.allowedActions,R.costView)&&allowed(me,row.allowedActions,R.costEdit):k==='minimumMinor'?grants.pair&&allowed(me,row.allowedActions,R.view)&&allowed(me,row.allowedActions,R.minimum):k==='saleMinor'?grants.pair&&allowed(me,row.allowedActions,R.view)&&allowed(me,row.allowedActions,R.edit):k==='taxClassId'?grants.tax&&allowed(me,row.allowedActions,R.view)&&allowed(me,row.allowedActions,R.edit)&&allowed(me,row.allowedActions,R.taxView):grants.sale&&allowed(me,row.allowedActions,R.view)&&allowed(me,row.allowedActions,R.edit));
 const ready=permitted&&row?.version==='0'&&row.itemCode===sku.itemCode;
 function submit(){if(ready&&!mutation.locked)mutation.submit({...plan.rate,expectedVersion:'0'});}
 useEffect(()=>{if(!started.current&&ready&&!mutation.locked){started.current=true;submit();}},[ready,mutation.locked]);
 // A restored unknown operation must be reconciled even if the live version is now nonzero.
 const blocked=!current.busy&&!current.error&&!ready&&!mutation.locked;
 const needsAttention=!!current.error||blocked||!!mutation.error;
 return <div className="product-save-operation">
 {current.error?<Retry error={current.error} reload={current.reload}/>:blocked?<p role="alert">Pricing has changed or is unavailable. Open the saved item to review its settings.</p>:<p role="status">Saving pricing &amp; tax…</p>}
 <Alert value={mutation.error}/><UnknownActions mutation={mutation}/>
 {!mutation.locked&&needsAttention&&<div className="product-inline-actions">{ready&&mutation.error&&<button type="button" className="primary-button" onClick={submit}>Retry pricing</button>}<button type="button" className="secondary-button" onClick={onLeave}>Open saved item</button></div>}
 </div>;
}
function ImageOperation({props,target,familyId,onDone,onLeave}:OperationProps&{familyId:string}){
 const {me,onUnauthorized}=props,{sku,plan}=target;
 const current=useLoad(async()=>{const [item,images]=await Promise.all([productApi.sku(familyId,sku.id),productApi.images(sku.id)]);return {sku:item,images};},sku.id+'|'+me.policyVersion,onUnauthorized);
 const stages=useRef<(Stage|undefined)[]>([]),live=useRef(true),busy=useRef(false),started=useRef(false);
 const [uploading,setUploading]=useState(false),[count,setCount]=useState(0),[error,setError]=useState<Notice|null>(null);
 useEffect(()=>{live.current=true;return()=>{live.current=false;};},[]);
 const mutation=useLogicalMutation<Omit<ProductImageLinks,'requestKey'>>(P.imageUpload,p=>productApi.linkImages(sku.id,p,me.csrfToken),onDone,onUnauthorized,me.user.id,'images|'+sku.id,async(key,a)=>{const receipt=await productApi.operation(key,a);if(receipt.resultRef!==sku.id)throw new FormInputFault('The change could not be confirmed for this item.');return receipt;});
 const permitted=!!current.data&&setupGrants(me.deliveredActions).images&&allowed(me,current.data.sku.allowedActions,P.edit);
 const row=current.data;
 const ready=permitted&&!!row&&row.sku.version===sku.version&&row.sku.itemCode===sku.itemCode&&row.images.items.length===0;
 async function uploadAndBind(){
  if(!ready||mutation.locked||busy.current)return;
  busy.current=true;setUploading(true);setError(null);mutation.clearError();
  try{
   if(stages.current.some(s=>s&&Date.parse(s.expiresAt)<=Date.now())){setError({message:'An image selection expired. Restart the image upload.'});return;}
   // At most two concurrent stage uploads. Keep successful slots on failure and bind in original selection order.
   const missing=plan.files.map((_,i)=>i).filter(i=>!stages.current[i]);
   for(let offset=0;offset<missing.length;offset+=2){
    const batch=missing.slice(offset,offset+2);
    const results=await Promise.allSettled(batch.map(i=>productApi.stage(plan.files[i]!,me.csrfToken)));
    if(!live.current)return;
    results.forEach((r,j)=>{if(r.status==='fulfilled')stages.current[batch[j]!]=r.value;});
    setCount(plan.files.filter((_,i)=>!!stages.current[i]).length);
    const failed=results.find(r=>r.status==='rejected');
    if(failed?.status==='rejected')throw failed.reason;
   }
   const ordered=plan.files.map((_,i)=>stages.current[i]);
   if(ordered.some(s=>!s||Date.parse(s.expiresAt)<=Date.now())){setError({message:'An image selection expired. Restart the image upload.'});return;}
   if(live.current)mutation.submit({existingOwnedRefs:[],stageIds:ordered.map(s=>s!.stageId),expectedVersion:sku.version});
  }catch(e){if(live.current){const n=notice(e);setError(n);if(n.status===401)onUnauthorized();}}
  finally{busy.current=false;if(live.current)setUploading(false);}
 }
 useEffect(()=>{if(!started.current&&ready&&!mutation.locked){started.current=true;void uploadAndBind();}},[ready,mutation.locked]);
 const locked=uploading||mutation.locked;
 const blocked=!current.busy&&!current.error&&!ready&&!locked;
 const needsAttention=!!current.error||blocked||!!error||!!mutation.error;
 return <div className="product-save-operation">
 {current.error?<Retry error={current.error} reload={current.reload}/>:blocked?<p role="alert">Images or item details have changed, or access is unavailable. Review the saved item; existing images will not be replaced.</p>:<p role="status">{mutation.state==='pending'?'Saving images…':'Uploading images…'} {count} of {plan.files.length}</p>}
 <Alert value={error??mutation.error}/><UnknownActions mutation={mutation}/>
 {!locked&&needsAttention&&<div className="product-inline-actions">{ready&&(error||mutation.error)&&<><button type="button" className="primary-button" onClick={()=>void uploadAndBind()}>Retry images</button><button type="button" className="secondary-button" onClick={()=>{stages.current=[];setCount(0);void uploadAndBind();}}>Restart upload</button></>}<button type="button" className="secondary-button" onClick={onLeave}>Open saved item</button></div>}
 </div>;
}
export function InitialItemSetup({props,id,setup,onFinish}:{props:Props;id:string;setup:InitialSetup;onFinish:()=>void}){
 const {me,onUnauthorized}=props,valid=setup.actor===me.user.id&&setup.policyVersion===me.policyVersion&&can(me,P.view);
 const result=useLoad(()=>valid?targets(id,setup.plans):Promise.resolve([]),id+'|'+me.policyVersion+'|'+valid,onUnauthorized);
 const [index,setIndex]=useState(0),[rateDone,setRateDone]=useState(false),[completed,setCompleted]=useState<string[]>([]),[finished,setFinished]=useState(false);
 const dialog=useRef<HTMLDialogElement>(null),navigated=useRef(false);
 const clear=useUnsavedDraft(!finished);
 const total=setup.plans.filter(hasSetup).length;
 useEffect(()=>{const el=dialog.current;if(el&&!el.open)el.showModal();return()=>{if(el?.open)el.close();};},[]);
 function finish(){clear();onFinish();}
 // Clear the draft guard before normal navigation. A canceled navigation leaves a truthful fallback in the same dialog.
 useEffect(()=>{if(finished&&!navigated.current){navigated.current=true;finish();}},[finished]);
 function leave(){if(window.confirm('The item is saved. Leave unfinished pricing or image setup? You can complete it later.'))finish();}
 function next(target:Target){setCompleted(old=>[...old,target.sku.itemCode]);setRateDone(false);if(index+1===total){clear();setFinished(true);}else setIndex(i=>i+1);}
 const target=result.data?.[index];
 return <dialog ref={dialog} className="product-save-dialog" aria-labelledby="product-saving-title" onCancel={e=>e.preventDefault()}>
 <h2 id="product-saving-title">{finished?'Item saved':'Saving item…'}</h2>
 <p className="workspace-note">{finished?'All entered details have been saved.':'Item created. Finishing the remaining details.'}</p>
 <progress aria-label="Item setup progress" max={total||1} value={completed.length}/>
 {total>1&&<p className="workspace-note">{completed.length} of {total} items configured</p>}
 {finished?<button type="button" className="primary-button" onClick={finish}>Open item</button>:!valid?<><p role="alert">Your access changed. Review the saved item.</p><button type="button" className="secondary-button" onClick={leave}>Open saved item</button></>:result.busy?<p role="status">Checking saved details…</p>:result.error?<><Retry error={result.error} reload={result.reload}/><button type="button" className="secondary-button" onClick={leave}>Open saved item</button></>:target?<div key={target.sku.id}>{total>1&&<p className="workspace-note">{target.sku.itemCode}</p>}{Object.keys(target.plan.rate).length>0&&!rateDone?<RateOperation props={props} target={target} onDone={()=>target.plan.files.length?setRateDone(true):next(target)} onLeave={leave}/>:<ImageOperation props={props} target={target} familyId={id} onDone={()=>next(target)} onLeave={leave}/>}</div>:<><p role="alert">Review the remaining settings in the saved item.</p><button type="button" className="secondary-button" onClick={leave}>Open saved item</button></>}
 </dialog>;
}
