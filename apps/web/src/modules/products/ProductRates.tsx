import {formInputMessage} from '../../shared/api.ts';
import {useDebouncedSearch} from '../../shared/use-debounced-search.ts';
import {useState,useRef} from 'react';
import type {ProductRatePatch,ProductRateView,ProductTaxSummary} from '@beaha/contracts';
import {Alert,Busy,Field,Footer,Pager,ReadField,Title,UnknownActions,useLogicalMutation,useUnsavedDraft,hasLogicalOperation} from '../identity/AdminShared.tsx';
import type {Notice} from '../identity/AdminShared.tsx';
import {LoadingLabel} from '../../shared/Loading.tsx';
import {allowed,can,useCursor,useLoad,Retry,Unavailable} from './ProductShared.tsx';
import type {Props} from './ProductShared.tsx';
import {R,pricingApi,displayMoney,minorToInput,rupeeMinor} from './pricing-api.ts';
type TaxChoice={id:string;name:string};
function TaxChoices({onSelect,onCancel,onUnauthorized}:{onSelect:(v:ProductTaxSummary)=>void;onCancel:()=>void;onUnauthorized:()=>void}){
 const [search,setSearch]=useState(''),[q,setQ]=useState(''),pages=useCursor(),data=useLoad(()=>pricingApi.taxes({search:q,cursor:pages.cursor,limit:25}),q+'|'+(pages.cursor??''),onUnauthorized);
 useDebouncedSearch(search,q,value=>{setQ(value);pages.reset();},true);
 return <section className="product-picker" aria-label="Choose tax class"><div className="admin-search"><input className="admin-input" aria-label="Search tax classes" value={search} maxLength={120} onChange={e=>setSearch(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();setQ(search.trim());pages.reset();data.reload();}}}/></div>
 {data.busy?<Busy/>:data.error?<><Alert value={data.error}/><button className="secondary-button" type="button" onClick={data.reload}>Refresh choices</button></>:<><div className="product-choice-list">{data.data?.items.map(v=><button type="button" className="secondary-button" key={v.id} onClick={()=>onSelect(v)}>{v.name} · {v.active?'Protected revision':'Not configured'}</button>)}</div>{!data.data?.items.length&&<p>No matching tax classes.</p>}{(pages.previous||data.data?.nextCursor)&&<div className="admin-pager"><button type="button" className="secondary-button" disabled={!pages.previous} onClick={pages.back}>Previous</button><button type="button" className="secondary-button" disabled={!data.data?.nextCursor} onClick={()=>data.data?.nextCursor&&pages.next(data.data.nextCursor)}>Next</button></div>}</>}
 <button type="button" className="text-button" onClick={onCancel}>Close choices</button></section>;
}
function RateEditor({props,row,cost,onBack,onRefresh,onConfirmed,confirmed,combined=false,embedded=false}:{props:Props;row:ProductRateView;cost:boolean;combined?:boolean;embedded?:boolean;onBack:()=>void;onRefresh:()=>void;onConfirmed:()=>void;confirmed:boolean}){
 const {me,onUnauthorized}=props,allow=(a:string)=>allowed(me,row.allowedActions,a);
 const showSelling=!cost&&can(me,R.view),showCost=(cost||combined)&&can(me,R.costView),saleCan=showSelling&&allow(R.view)&&allow(R.edit),minCan=showSelling&&allow(R.view)&&allow(R.minimum),costCan=showCost&&allow(R.costView)&&allow(R.costEdit),canEdit=saleCan||minCan||costCan;
 const [sale,setSale]=useState(minorToInput(row.saleMinor)),[minimum,setMinimum]=useState(minorToInput(row.minimumMinor)),[purchase,setPurchase]=useState(minorToInput(row.purchaseMinor)),[mrp,setMrp]=useState(minorToInput(row.mrpMinor)),[discount,setDiscount]=useState(row.discountApplicable==null?'':String(row.discountApplicable)),[tax,setTax]=useState<TaxChoice|null>(row.taxClassId&&row.taxClassName?{id:row.taxClassId,name:row.taxClassName}:null),[chooseTax,setChooseTax]=useState(false),[local,setLocal]=useState<Notice|null>(null);
 const preferred=combined?(saleCan?R.edit:minCan?R.minimum:R.costEdit):cost?R.costEdit:saleCan?R.edit:R.minimum;
 const [action]=useState(()=>combined?[R.edit,R.minimum,R.costEdit].find(a=>hasLogicalOperation(me.user.id,a,'rate|'+row.skuId+'|'+(a===R.costEdit?'cost':'price')))??preferred:preferred);
 const recoveryOnly=action!==preferred;
 const Frame=embedded?'section':'main',Actions=embedded?InlineActions:Footer;
 const rateDraft=JSON.stringify([sale,minimum,purchase,mrp,discount,tax?.id]),rateDraftInitial=useRef(rateDraft);
 const clearDraft=useUnsavedDraft(rateDraft!==rateDraftInitial.current);
 const m=useLogicalMutation<Omit<ProductRatePatch,'requestKey'>>(action,p=>pricingApi.saveRate(row.skuId,p,me.csrfToken),()=>{clearDraft();onConfirmed();},onUnauthorized,me.user.id,'rate|'+row.skuId+'|'+(action===R.costEdit?'cost':'price'),pricingApi.operation);
 const stale=m.error?.code==='STALE_RECORD',locked=m.locked||stale||recoveryOnly,error=local??m.error,taxCan=saleCan&&allow(R.taxView);
 const clear=()=>{setLocal(null);if(!stale)m.clearError();};
 function submit(){
  if(!canEdit||locked||recoveryOnly)return;clear();
  try{
   const p:Omit<ProductRatePatch,'requestKey'>={expectedVersion:row.version};
   if(costCan)p.purchaseMinor=rupeeMinor(purchase,'purchase cost');
   if(saleCan){p.saleMinor=rupeeMinor(sale,'selling price');p.mrpMinor=rupeeMinor(mrp,'MRP');p.discountApplicable=discount===''?null:discount==='true';if(taxCan)p.taxClassId=tax?.id??null;}
   if(minCan)p.minimumMinor=rupeeMinor(minimum,'minimum price');
   if(p.saleMinor==='0'){setLocal({field:'saleMinor',message:'A zero selling price requires an approved business rule.'});return;}
   const s=p.saleMinor!==undefined?p.saleMinor:row.saleMinor,n=p.minimumMinor!==undefined?p.minimumMinor:row.minimumMinor;
   if(showSelling&&s!==undefined&&n!==undefined){if((s===null)!==(n===null)){setLocal({field:'minimumMinor',message:'Configure selling and minimum prices together, or clear both.'});return;}if(s!==null&&n!==null&&BigInt(n)>BigInt(s)){setLocal({field:'minimumMinor',message:'Minimum price cannot exceed selling price.'});return;}}
   m.submit(p);
  }catch(e){setLocal({message:formInputMessage(e,'Review the rate details.')});}
 }
 const amount=(field:string,label:string,value:string,set:(s:string)=>void,editable:boolean,current:string|null|undefined)=>editable?<Field label={label+' (INR)'} id={field} error={error}><input className="admin-input" id={field} inputMode="decimal" maxLength={20} disabled={locked} value={value} aria-invalid={error?.field===field} onChange={e=>{set(e.target.value);clear();}} placeholder="Not configured"/></Field>:<ReadField label={label} value={displayMoney(current)}/>;
 return <><Frame className={embedded?"product-inline-section":"workspace-content product-content"}>{embedded?<h2>Pricing &amp; tax</h2>:<Title title={cost?'Purchase cost':'Selling prices'} subtitle={row.productName+' · '+row.itemCode} back={m.locked?undefined:onBack}/>}
 {confirmed&&<p className="product-confirmed" role="status">Change confirmed.</p>}
 <form id="rate-form" className="workspace-card admin-form product-form" onSubmit={e=>{e.preventDefault();submit();}}>
 <div className={combined?"product-amount-grid":"product-inline-section"}>{showCost&&amount('purchaseMinor','Purchase cost',purchase,setPurchase,costCan,row.purchaseMinor)}
 {showSelling&&<>
 <ReadField label="Price status" value={row.priceConfigured?'Configured':'Not configured'}/>
 {amount('saleMinor','Selling price',sale,setSale,saleCan,row.saleMinor)}
 {row.minimumMinor!==undefined&&amount('minimumMinor','Minimum price',minimum,setMinimum,minCan,row.minimumMinor)}
 {amount('mrpMinor','MRP',mrp,setMrp,saleCan,row.mrpMinor)}
 {saleCan?<Field label="Discount applicability" id="discountApplicable" error={error}><select className="admin-select" id="discountApplicable" value={discount} disabled={locked} onChange={e=>{setDiscount(e.target.value);clear();}}><option value="">Not configured</option><option value="true">Applicable</option><option value="false">Not applicable</option></select></Field>:<ReadField label="Discount applicability" value={row.discountApplicable==null?'Not configured':row.discountApplicable?'Applicable':'Not applicable'}/>}
 {row.taxClassId!==undefined&&(taxCan?<div className="product-picker-wrap"><Field label="Tax classification" id="taxClassId" error={error}><button type="button" id="taxClassId" className="secondary-button product-select" disabled={locked} aria-expanded={chooseTax&&!locked} onClick={()=>setChooseTax(v=>!v)}>{tax?.name??'Choose tax class'}</button></Field>{tax&&<button type="button" className="text-button" disabled={locked} onClick={()=>{setTax(null);clear();}}>Clear tax class</button>}{chooseTax&&!locked&&<TaxChoices onSelect={v=>{setTax({id:v.id,name:v.name});setChooseTax(false);clear();}} onCancel={()=>setChooseTax(false)} onUnauthorized={onUnauthorized}/>}</div>:<ReadField label="Tax classification" value={row.taxClassName??'Not configured'}/>)}
 <ReadField label="Tax policy" value={taxCan&&(tax?.id??null)!==row.taxClassId?'Pending save — policy will be rechecked':row.taxConfigured?'Verified for current date':'Not configured'}/>
 </>}</div>{showSelling&&<p className="workspace-note">Retail selling prices are GST-inclusive when an applicable policy is verified. Unverified tax drafts cannot be used for billing. Blank prices mean not configured, not zero.</p>}
 {!canEdit&&<p className="workspace-note">Read only with your current access.</p>}</form>
 <Alert value={error}/>{(stale||recoveryOnly&&!m.locked)&&<button className="secondary-button" onClick={onRefresh}>Refresh current rates</button>}<UnknownActions mutation={m}/></Frame>
 {(canEdit||m.locked)&&<Actions><button className="secondary-button" disabled={m.locked} onClick={onBack}>Cancel</button><button form="rate-form" type="submit" className="primary-button" disabled={locked||recoveryOnly}><LoadingLabel active={m.state==='pending'}>{cost?'Save purchase cost':'Save pricing'}</LoadingLabel></button></Actions>}</>;
}
function InlineActions({children}:{children:import('react').ReactNode}){return <div className="product-inline-actions">{children}</div>;}
export function ProductRates({props,skuId,cost,onBack,combined=false,embedded=false,onSaved}:{props:Props;skuId:string;cost:boolean;onBack:()=>void;combined?:boolean;embedded?:boolean;onSaved?:()=>void}){
 const permit=combined?(can(props.me,R.view)||can(props.me,R.costView)):can(props.me,cost?R.costView:R.view),[confirmed,setConfirmed]=useState(false);
 const result=useLoad(()=>permit?pricingApi.rate(skuId,props.me.deliveredActions):Promise.resolve(null),skuId+'|'+cost+'|'+combined+'|'+props.me.policyVersion+'|'+permit,props.onUnauthorized);
 if(!permit)return <Unavailable onBack={onBack}/>;
 if(result.busy)return embedded?<Busy/>:<main className="workspace-content"><Busy/></main>;
 if(result.error)return embedded?<Retry error={result.error} reload={result.reload}/>:<main className="workspace-content"><Title title={cost?'Purchase cost':'Selling prices'} back={onBack}/><Retry error={result.error} reload={result.reload}/></main>;
 if(!result.data)return <Unavailable onBack={onBack}/>;
 return <RateEditor key={result.data.version} props={props} row={result.data} cost={cost} combined={combined} embedded={embedded} onBack={onBack} onRefresh={()=>{setConfirmed(false);result.reload();}} onConfirmed={()=>{setConfirmed(true);result.reload();onSaved?.();}} confirmed={confirmed}/>;
}
