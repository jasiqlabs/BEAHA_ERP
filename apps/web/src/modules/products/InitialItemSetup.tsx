import {useEffect,useRef,useState} from 'react';
import type {ProductImageLinks,ProductRatePatch,ProductSkuView} from '@beaha/contracts';
import {Alert,Busy,Title,UnknownActions,notice,useLogicalMutation,useUnsavedDraft} from '../identity/AdminShared.tsx';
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
 return <section className="workspace-card product-setup-progress"><h2>Saving pricing · {sku.itemCode}</h2>
 {current.busy?<Busy/>:current.error?<Retry error={current.error} reload={current.reload}/>:!ready&&!mutation.locked?<p role="alert">Pricing was already changed or access is unavailable. Open the saved item to review its current settings; nothing will be overwritten.</p>:null}
 <Alert value={mutation.error}/><UnknownActions mutation={mutation}/>
 {mutation.state==='pending'&&<p role="status">Saving authorized pricing and tax settings…</p>}
 {!mutation.locked&&<div className="admin-actions">{ready&&mutation.error&&<button type="button" className="primary-button" onClick={submit}>Retry pricing</button>}<button type="button" className="secondary-button" onClick={onLeave}>Open saved item</button></div>}
 </section>;
}
function ImageOperation({props,target,familyId,onDone,onLeave}:OperationProps&{familyId:string}){
 const {me,onUnauthorized}=props,{sku,plan}=target;
 const current=useLoad(async()=>({sku:await productApi.sku(familyId,sku.id),images:await productApi.images(sku.id)}),sku.id+'|'+me.policyVersion,onUnauthorized);
 const stages=useRef<Stage[]>([]),live=useRef(true),busy=useRef(false),started=useRef(false);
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
   if(stages.current.some(s=>Date.parse(s.expiresAt)<=Date.now())){setError({message:'An image selection expired. Restart the image upload.'});return;}
   while(stages.current.length<plan.files.length){
    const stage=await productApi.stage(plan.files[stages.current.length]!,me.csrfToken);
    if(!live.current)return;
    stages.current.push(stage);setCount(stages.current.length);
   }
   if(stages.current.some(s=>Date.parse(s.expiresAt)<=Date.now())){setError({message:'An image selection expired. Restart the image upload.'});return;}
   if(live.current)mutation.submit({existingOwnedRefs:[],stageIds:stages.current.map(s=>s.stageId),expectedVersion:sku.version});
  }catch(e){if(live.current){const n=notice(e);setError(n);if(n.status===401)onUnauthorized();}}
  finally{busy.current=false;if(live.current)setUploading(false);}
 }
 useEffect(()=>{if(!started.current&&ready&&!mutation.locked){started.current=true;void uploadAndBind();}},[ready,mutation.locked]);
 const locked=uploading||mutation.locked;
 return <section className="workspace-card product-setup-progress"><h2>Saving images · {sku.itemCode}</h2>
 {current.busy?<Busy/>:current.error?<Retry error={current.error} reload={current.reload}/>:!ready&&!locked?<p role="alert">The item or its images have changed, or access is unavailable. Open the saved item to review; existing images will not be replaced.</p>:null}
 <p role="status">{count} of {plan.files.length} images uploaded. {mutation.state==='pending'?'Linking private images…':uploading?'Uploading…':''}</p>
 <Alert value={error??mutation.error}/><UnknownActions mutation={mutation}/>
 {!locked&&<div className="admin-actions">{ready&&(error||mutation.error)&&<><button type="button" className="primary-button" onClick={()=>void uploadAndBind()}>Retry images</button><button type="button" className="secondary-button" onClick={()=>{stages.current=[];setCount(0);void uploadAndBind();}}>Restart image upload</button></>}<button type="button" className="secondary-button" onClick={onLeave}>Open saved item</button></div>}
 </section>;
}
export function InitialItemSetup({props,id,setup,onFinish}:{props:Props;id:string;setup:InitialSetup;onFinish:()=>void}){
 const {me,onUnauthorized}=props,valid=setup.actor===me.user.id&&setup.policyVersion===me.policyVersion&&can(me,P.view);
 const result=useLoad(()=>valid?targets(id,setup.plans):Promise.resolve([]),id+'|'+me.policyVersion+'|'+valid,onUnauthorized);
 const [index,setIndex]=useState(0),[rateDone,setRateDone]=useState(false),[completed,setCompleted]=useState<string[]>([]),[finished,setFinished]=useState(false);
 const clear=useUnsavedDraft(!finished);
 const total=setup.plans.filter(hasSetup).length;
 function finish(){clear();onFinish();}
 function leave(){if(window.confirm('The item is saved. Leave unfinished pricing or image setup? You can configure it in the saved item.'))finish();}
 function next(target:Target){setCompleted(old=>[...old,target.sku.itemCode]);setRateDone(false);if(index+1===total){clear();setFinished(true);}else setIndex(i=>i+1);}
 const target=result.data?.[index];
 if(finished)return <main className="workspace-content product-content"><Title title="Item saved" subtitle="All entered item setup operations have been confirmed."/><section className="workspace-card product-setup-progress"><p className="product-confirmed" role="status">{completed.length} of {total} configured items completed.</p><p>Completed: {completed.join(', ')}</p><p className="workspace-note">No inventory movement has been posted.</p><button type="button" className="primary-button" onClick={finish}>Open item workspace</button></section></main>;
 return <main className="workspace-content product-content"><Title title="Item saved — completing setup" subtitle="The item and its variants are already saved. Do not create them again."/>
 <section className="workspace-card product-setup-progress"><p role="status">{completed.length} of {total} configured items completed.</p>{completed.length>0&&<p className="workspace-note">Completed: {completed.join(', ')}</p>}{rateDone&&target&&<p role="status">Pricing saved for {target.sku.itemCode}. Completing image setup.</p>}<p className="workspace-note">Pricing and images use separate confirmed operations. Keep this page open until setup finishes.</p></section>
 {!valid?<section className="workspace-card product-setup-progress"><p role="alert">Your access changed. Open the saved item to review its settings.</p><button type="button" className="secondary-button" onClick={leave}>Open saved item</button></section>:result.busy?<Busy message="Checking saved items…"/>:result.error?<section className="workspace-card product-setup-progress"><Retry error={result.error} reload={result.reload}/><button type="button" className="secondary-button" onClick={leave}>Open saved item</button></section>:target?<div key={target.sku.id}>{Object.keys(target.plan.rate).length>0&&!rateDone?<RateOperation props={props} target={target} onDone={()=>target.plan.files.length?setRateDone(true):next(target)} onLeave={leave}/>:<ImageOperation props={props} target={target} familyId={id} onDone={()=>next(target)} onLeave={leave}/>}</div>:<section className="workspace-card product-setup-progress"><p role="alert">Setup could not be matched to a saved item. Review its current settings.</p><button type="button" className="secondary-button" onClick={leave}>Open saved item</button></section>}
 </main>;
}
