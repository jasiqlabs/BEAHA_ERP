import {useEffect,useRef,useState} from 'react';
import type {ProductImageLinks,ProductRatePatch,ProductSkuView} from '@beaha/contracts';
import {Alert,UnknownActions,useLogicalMutation,useUnsavedDraft} from '../identity/AdminShared.tsx';
import {FormInputFault,RequestFault,formInputMessage} from '../../shared/api.ts';
import {productApi,P} from './product-api.ts';
import {pricingApi,R} from './pricing-api.ts';
import {can,useLoad,Retry} from './ProductShared.tsx';
import type {Props} from './ProductShared.tsx';
import {hasSetup,initialRateAction,resolveInitialTargets,setupGrants} from './item-setup-plan.ts';
import type {InitialSetup,SetupPlan} from './item-setup-plan.ts';
type Target={plan:SetupPlan;sku:ProductSkuView};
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
 const started=useRef(false);
 const mutation=useLogicalMutation<Omit<ProductRatePatch,'requestKey'>>(action,p=>pricingApi.saveRate(sku.id,p,me.csrfToken),onDone,onUnauthorized,me.user.id,'rate|'+sku.id+'|'+(action===R.costEdit?'cost':'price'),async(key,a)=>{const receipt=await pricingApi.operation(key,a);if(receipt.resultRef!==sku.id)throw new FormInputFault('The change could not be confirmed for this item.');return receipt;});
 const grants=setupGrants(me.deliveredActions),ready=Object.keys(plan.rate).every(k=>k==='purchaseMinor'?grants.cost:k==='minimumMinor'||k==='saleMinor'?grants.pair:k==='taxClassId'?grants.tax:grants.sale);
 // The freshly resolved SKU and server version-zero guard replace a redundant rate read.
 function submit(){if(ready&&!mutation.locked)mutation.submit({...plan.rate,expectedVersion:'0'});}
 useEffect(()=>{if(!started.current&&ready&&!mutation.locked){started.current=true;submit();}},[ready,mutation.locked]);
 const stale=mutation.error?.code==='STALE_RECORD';
 return <div className="product-save-operation">
 <p role="status">{mutation.error?'Pricing needs attention.':ready?'Saving pricing & tax…':'Pricing access changed. Review the saved item.'}</p>
 <Alert value={mutation.error}/><UnknownActions mutation={mutation}/>
 {!mutation.locked&&(!ready||mutation.error)&&<div className="product-inline-actions">{ready&&mutation.error&&!stale&&<button type="button" className="primary-button" onClick={submit}>Retry pricing</button>}<button type="button" className="secondary-button" onClick={onLeave}>Open saved item</button></div>}
 </div>;
}
function ImageOperation({props,target,onDone,onLeave}:OperationProps&{familyId:string}){
 const {me,onUnauthorized}=props,{sku,plan}=target,started=useRef(false);
 const mutation=useLogicalMutation<Omit<ProductImageLinks,'requestKey'>>(P.imageUpload,p=>productApi.linkImages(sku.id,p,me.csrfToken),onDone,onUnauthorized,me.user.id,'images|'+sku.id,async(key,a)=>{const receipt=await productApi.operation(key,a);if(receipt.resultRef!==sku.id)throw new FormInputFault('The change could not be confirmed for this item.');return receipt;});
 const ready=setupGrants(me.deliveredActions).images&&sku.version==='1'&&!!plan.stages&&plan.stages.length===plan.files.length&&plan.stages.every(s=>Date.parse(s.expiresAt)>Date.now());
 // Image bytes were already staged on user selection. The server still verifies stage ownership, integrity and SKU version.
 function submit(){if(ready&&!mutation.locked)mutation.submit({existingOwnedRefs:[],stageIds:plan.stages!.map(s=>s.stageId),expectedVersion:sku.version});}
 useEffect(()=>{if(!started.current&&ready&&!mutation.locked){started.current=true;submit();}},[ready,mutation.locked]);
 const stale=mutation.error?.code==='STALE_RECORD'||mutation.error?.code==='PRODUCT_IMAGE_STAGE_UNAVAILABLE';
 return <div className="product-save-operation">
 <p role="status">{mutation.error?'Image links need attention.':ready?'Linking uploaded images…':'An image expired or access changed. Open the saved item to finish its images.'}</p>
 <Alert value={mutation.error}/><UnknownActions mutation={mutation}/>
 {!mutation.locked&&(!ready||mutation.error)&&<div className="product-inline-actions">{ready&&mutation.error&&!stale&&<button type="button" className="primary-button" onClick={submit}>Retry image links</button>}<button type="button" className="secondary-button" onClick={onLeave}>Open saved item</button></div>}
 </div>;
}
export function InitialItemSetup({props,id,setup,onFinish}:{props:Props;id:string;setup:InitialSetup;onFinish:()=>void}){
 const {me,onUnauthorized}=props,valid=setup.actor===me.user.id&&setup.policyVersion===me.policyVersion&&can(me,P.view);
 const total=setup.plans.filter(hasSetup).length;
 const result=useLoad(()=>valid&&total?targets(id,setup.plans):Promise.resolve([]),id+'|'+me.policyVersion+'|'+valid,onUnauthorized);
 const [index,setIndex]=useState(0),[rateDone,setRateDone]=useState(false),[completed,setCompleted]=useState<string[]>([]),[finished,setFinished]=useState(total===0);
 const dialog=useRef<HTMLDialogElement>(null);
 const clear=useUnsavedDraft(!finished);
 useEffect(()=>{const el=dialog.current;if(el&&!el.open)el.showModal();return()=>{if(el?.open)el.close();};},[]);
 function finish(){clear();onFinish();}
 // Keep the confirmed result visible until the user explicitly opens the item.
 function leave(){if(window.confirm('The item is saved. Leave unfinished pricing or image setup? You can complete it later.'))finish();}
 function next(target:Target){setCompleted(old=>[...old,target.sku.itemCode]);setRateDone(false);if(index+1===total){clear();setFinished(true);}else setIndex(i=>i+1);}
 const target=result.data?.[index];
 return <dialog ref={dialog} className="product-save-dialog" aria-labelledby="product-saving-title" onCancel={e=>e.preventDefault()}>
 <div className="product-save-heading"><span className="product-save-symbol" aria-hidden="true">{finished?"✓":"↻"}</span><div><h2 id="product-saving-title">{finished?'Item saved':'Saving item…'}</h2><p className="workspace-note">{finished?"All entered details have been saved.":"Item created. Finishing the remaining details."}</p></div></div>
 <progress aria-label="Item setup progress" max={total||1} value={finished?total||1:completed.length}/>
 <div className="product-save-progress-label"><span>{total?completed.length+' of '+total+' variants configured':'Item creation confirmed'}</span><strong>{finished?100:Math.round(completed.length/Math.max(total,1)*100)}%</strong></div><div className="product-save-checklist"><p>✓ Item and variants created</p><p>{finished?total?"✓ Entered pricing and image links confirmed":"No optional setup requested":"• Finishing entered pricing and image links"}</p></div>
 {finished?<button type="button" className="primary-button" onClick={finish}>{can(me,P.view)?"Open item":"Return to items"}</button>:!valid?<><p role="alert">Your access changed. Review the saved item.</p><button type="button" className="secondary-button" onClick={leave}>Open saved item</button></>:result.busy?<p role="status">Checking saved details…</p>:result.error?<><Retry error={result.error} reload={result.reload}/><button type="button" className="secondary-button" onClick={leave}>Open saved item</button></>:target?<div key={target.sku.id}>{total>1&&<p className="workspace-note">{target.sku.itemCode}</p>}{Object.keys(target.plan.rate).length>0&&!rateDone?<RateOperation props={props} target={target} onDone={()=>target.plan.files.length?setRateDone(true):next(target)} onLeave={leave}/>:<ImageOperation props={props} target={target} familyId={id} onDone={()=>next(target)} onLeave={leave}/>}</div>:<><p role="alert">Review the remaining settings in the saved item.</p><button type="button" className="secondary-button" onClick={leave}>Open saved item</button></>}
 </dialog>;
}
