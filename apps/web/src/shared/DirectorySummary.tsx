import type {DirectorySummary} from '@beaha/contracts';
import './directory-summary.css';

export function DirectorySummaryCards({summary,busy,noun,status,onStatus}:{summary?:DirectorySummary|null;busy:boolean;noun:string;status?:'all'|'active'|'inactive';onStatus?:(v:'all'|'active'|'inactive')=>void}){
 const values=[['Total',summary?.total,'all'],['Active',summary?.active,'active'],['Inactive',summary?.inactive,'inactive']] as const;
 return <section className="directory-summary" aria-label="Directory totals" aria-busy={busy} aria-live="polite">{values.map(([label,value,key])=>{const contents=<><span className="directory-summary-label">{label} {noun}</span><strong className="directory-summary-value">{busy?'—':value===undefined?'—':value.toLocaleString('en-IN')}</strong></>;return onStatus?<button type="button" className="directory-summary-card" key={key} aria-pressed={status===key} disabled={busy||!summary} onClick={()=>onStatus(key)}>{contents}</button>:<div className="directory-summary-card" key={key}>{contents}</div>;})}<p className="directory-summary-caption">{busy?'Loading totals…':!summary?'Totals unavailable. Refresh to try again.':'Matching authorized records across all pages. Totals follow applied filters.'}</p></section>;
}
