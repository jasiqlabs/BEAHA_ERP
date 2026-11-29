import {useEffect,useState} from 'react';
import type {AuthMe,EstimateDetail,LocationOption,SaleCompletionInput} from '@beaha/contracts';
import {estimateApi} from './estimate-api.ts';
import {PosManagement} from '../sales/PosManagement.tsx';
import {posError} from '../sales/pos-api.ts';
import {Alert,Busy,Title,UnknownActions,hasLogicalOperation,useLogicalMutation} from '../identity/AdminShared.tsx';
type Props={me:AuthMe;id:string;workingLocation?:LocationOption;onNavigate:(p:string)=>void;onUnauthorized:()=>void};
const action='estimates.convert';
type Pending=Omit<SaleCompletionInput,'requestKey'>&{expectedVersion?:string};
function send(id:string,body:Pending&{requestKey:string},csrf:string){if(!body.expectedVersion)throw Error('Review the original estimate conversion.');return estimateApi.convert(id,{expectedVersion:body.expectedVersion,currentSaleQuoteInput:body.quoteInput,reviewedSaleFingerprint:body.reviewedFingerprint,requestKey:body.requestKey},csrf);}
export function EstimateConversion(p:Props){
 if(!['estimates.view',action,'sales.pos.view','sales.pos.quote','sales.pos.complete','customers.lookup','products.pricing.view','locations.context'].every(k=>p.me.deliveredActions.includes(k)))return <main className="workspace-content estimate-page"><Title title="Estimate unavailable"/><p role="alert">Current estimate and billing permissions are required.</p><button className="secondary-button" onClick={()=>p.onNavigate('/estimates')}>Back to estimates</button></main>;
 return hasLogicalOperation(p.me.user.id,action,p.id)?<Recovery {...p}/>:<OpenConversion {...p}/>;
}
function Recovery(p:Props){
 const mutation=useLogicalMutation<Pending>(action,async body=>{const r=await send(p.id,body,p.me.csrfToken);return {resultRef:r.saleRef,resultVersion:'1'};},()=>p.onNavigate('/estimates/'+p.id),p.onUnauthorized,p.me.user.id,p.id,async key=>{const r=await estimateApi.conversionOperation(key);return {resultRef:r.saleRef,resultVersion:'1'};});
 return <main className="workspace-content estimate-page"><Title title="Check original conversion"/><p>The previous result has not been confirmed. Check the original request before starting another conversion.</p><Alert value={mutation.error}/><UnknownActions mutation={mutation}/>{!mutation.locked&&<button className="primary-button" onClick={()=>p.onNavigate('/estimates/'+p.id)}>Refresh saved estimate</button>}</main>;
}
function OpenConversion(p:Props){
 const [d,setD]=useState<EstimateDetail|null>(null),[busy,setBusy]=useState(true),[error,setError]=useState(''),[rev,setRev]=useState(0);
 useEffect(()=>{let active=true;setD(null);setError('');setBusy(true);void estimateApi.detail(p.id,'conversion').then(v=>{if(active)setD(v);}).catch(e=>{if(active)setError(posError(e,p.onUnauthorized));}).finally(()=>{if(active)setBusy(false);});return()=>{active=false;};},[p.id,rev]);
 if(busy)return <main className="workspace-content estimate-page"><Busy message="Loading current conversion details…"/></main>;
 if(!d?.conversionContext)return <main className="workspace-content estimate-page"><Title title="Estimate unavailable" back={()=>p.onNavigate('/estimates')}/><Alert value={error?{message:error}:null}/><button className="secondary-button" onClick={()=>p.onNavigate('/estimates/'+p.id)}>Refresh saved estimate</button><button className="secondary-button" onClick={()=>setRev(v=>v+1)}>Retry current review</button></main>;
 if(!p.workingLocation?.active||p.workingLocation.type!=='BRANCH'||p.workingLocation.id!==d.conversionContext.branchId)return <main className="workspace-content estimate-page"><Title title="Convert estimate" subtitle={d.numberDisplay}/><p role="alert">Choose the estimate's original active branch: {d.branchName}.</p><button className="primary-button" onClick={()=>p.onNavigate('/working-location')}>Choose branch</button><button className="secondary-button" onClick={()=>p.onNavigate('/estimates/'+p.id)}>Back to estimate</button></main>;
 return <PosManagement {...p} estimateConversion={{id:d.id,version:d.version,numberDisplay:d.numberDisplay,totalMinor:d.totalMinor,context:d.conversionContext,labels:d.lines.map(l=>l.productLabel),complete:(body,version,csrf)=>send(p.id,{...body,expectedVersion:version},csrf),operation:estimateApi.conversionOperation}}/>;
}
