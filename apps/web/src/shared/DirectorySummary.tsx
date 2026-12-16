import type {ComponentProps} from 'react';
import type {DirectorySummary} from '@beaha/contracts';
import {WorkspaceIcon} from './WorkspaceIcon.tsx';
import {summaryValue} from './summary-value.ts';
import './directory-summary.css';

export type SummaryTone='primary'|'success'|'danger'|'warning'|'neutral';
export type SummaryMetric={
 key:string;label:string;value?:number|string;icon:ComponentProps<typeof WorkspaceIcon>['name'];
 tone?:SummaryTone;iconClass?:string;description?:string;onSelect?:()=>void;selected?:boolean;disabled?:boolean;
};

/** One presentation for directory counts, attendance counts and exact formatted financial totals. */
export function SummaryCards({cards,busy,caption,label='Directory totals'}:{cards:readonly SummaryMetric[];busy:boolean;caption:string;label?:string}){
 return <section className={'directory-summary'+(cards.length===4?' directory-summary-four':'')} aria-label={label} aria-busy={busy} aria-live="polite">{cards.map(card=>{
  const contents=<><span className={'directory-summary-icon '+(card.iconClass??'all')}><WorkspaceIcon name={card.icon}/></span><span className="directory-summary-content"><span className="directory-summary-label">{card.label}</span><strong className="directory-summary-value">{summaryValue(card.value,busy)}</strong>{card.description&&<small>{card.description}</small>}</span></>;
  return card.onSelect?<button type="button" className="directory-summary-card" key={card.key} data-tone={card.tone} aria-pressed={card.selected} disabled={busy||card.disabled} onClick={card.onSelect}>{contents}</button>:<div className="directory-summary-card" key={card.key} data-tone={card.tone}>{contents}</div>;
 })}<p className="directory-summary-caption">{caption}</p></section>;
}

/** Backwards-compatible adapter for Users, Roles, Locations and Employees. */
export function DirectorySummaryCards({summary,busy,noun,status,onStatus,extra}:{summary?:DirectorySummary|null;busy:boolean;noun:string;extra?:{label:string;value?:number};status?:'all'|'active'|'inactive';onStatus?:(v:'all'|'active'|'inactive')=>void}){
 const values=[['Total',summary?.total,'all'],['Active',summary?.active,'active'],['Inactive',summary?.inactive,'inactive']] as const;
 const cards:SummaryMetric[]=values.map(([label,value,key])=>({key,label:label+' '+noun,value,iconClass:key,icon:key==='active'?'shield':key==='inactive'?'close':noun==='roles'?'shield':noun==='branches'?'building':noun==='warehouses'?'warehouse':noun==='registrations'?'file':'users',description:'Matching records',...(onStatus?{onSelect:()=>onStatus(key),selected:status===key,disabled:!summary}:{})}));
 if(extra)cards.push({key:'extra',label:extra.label,value:extra.value,icon:'user',description:'Matching records'});
 return <SummaryCards cards={cards} busy={busy} caption={busy?'Loading totals…':!summary?'Totals unavailable. Refresh to try again.':'Matching authorized records across all pages. Totals follow applied filters.'}/>;
}

/** Counts from an authorized bounded page; never represented as directory totals. */
export function PageSummaryCards({cards,busy,available,label='Current page summary'}:{cards:readonly SummaryMetric[];busy:boolean;available:boolean;label?:string}){
 return <SummaryCards cards={available?cards:cards.map(c=>({...c,value:undefined,disabled:true}))} busy={busy} label={label} caption={busy?'Loading current page…':available?'Counts are for this page. Filters apply to the authorized directory.':'Current page summary unavailable.'}/>;
}
type StatusFilter='all'|'active'|'inactive';
/** Optional status actions use the caller's existing server filter, not a local page filter. */
export function PageStatusCards({rows,busy,noun,icon='box',status,onStatus,allowAll=true}:{rows?:readonly {active:boolean}[];busy:boolean;noun:string;icon?:SummaryMetric['icon'];status?:StatusFilter;onStatus?:(value:StatusFilter)=>void;allowAll?:boolean}){
 const action=(key:StatusFilter)=>onStatus&&(key!=='all'||allowAll)?{onSelect:()=>onStatus(key),selected:status===key}: {};
 return <PageSummaryCards busy={busy} available={rows!==undefined} label={noun+' on this page'} cards={[
  {key:'shown',label:noun+' shown',value:rows?.length,icon,iconClass:'all',tone:'primary',...action('all')},
  {key:'active',label:'Active',value:rows?.filter(r=>r.active).length,icon:'shield',iconClass:'active',tone:'success',...action('active')},
  {key:'inactive',label:'Inactive',value:rows?.filter(r=>!r.active).length,icon:'close',iconClass:'inactive',tone:'danger',...action('inactive')}
 ]}/>;
}
