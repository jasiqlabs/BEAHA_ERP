import type {DirectorySummary} from '@beaha/contracts';
import './directory-summary.css';

export function DirectorySummaryCards({summary,busy,noun}:{summary?:DirectorySummary|null;busy:boolean;noun:string}){
 const values=[['Total',summary?.total],['Active',summary?.active],['Inactive',summary?.inactive]] as const;
 return <section className="directory-summary" aria-label="Directory totals" aria-busy={busy} aria-live="polite">{values.map(([label,value])=><div className="directory-summary-card" key={label}><span className="directory-summary-label">{label} {noun}</span><strong className="directory-summary-value">{busy?'—':value===undefined?'—':value.toLocaleString('en-IN')}</strong></div>)}<p className="directory-summary-caption">{busy?'Loading totals…':!summary?'Totals unavailable. Refresh to try again.':'Matching authorized records across all pages. Totals follow applied filters.'}</p></section>;
}
