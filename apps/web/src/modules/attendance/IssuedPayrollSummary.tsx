import type {IssuedPayrollSummary as Summary} from '@beaha/contracts';
import {WorkspaceIcon} from '../../shared/WorkspaceIcon.tsx';
import {aggregateMoney} from './payroll-api.ts';
import '../../shared/directory-summary.css';
export function IssuedPayrollSummary({summary,busy,matching}:{summary?:Summary;busy:boolean;matching:boolean}){
 const items=[{label:'Issued payslips',value:summary?.count.toLocaleString('en-IN'),icon:'receipt' as const},{label:'Issued gross',value:summary&&aggregateMoney(summary.grossMinor),icon:'wallet' as const},{label:'Issued deductions',value:summary&&aggregateMoney(summary.deductionMinor),icon:'book' as const},{label:'Issued net payable',value:summary&&aggregateMoney(summary.netMinor),icon:'cash' as const}];
 return <section className="directory-summary directory-summary-four" aria-label="Issued payroll totals" aria-busy={busy} aria-live="polite">{items.map(item=><div className="directory-summary-card" key={item.label}><span className="directory-summary-icon all"><WorkspaceIcon name={item.icon}/></span><span className="directory-summary-content"><span className="directory-summary-label">{item.label}</span><strong className="directory-summary-value">{busy?'—':item.value??'—'}</strong></span></div>)}<p className="directory-summary-caption">{busy?'Loading totals…':!summary?'Totals unavailable. Refresh to try again.':matching?'Matching issued payslips across all pages.':'All issued payslips for the selected workplace and period, independent of name search.'} {summary&&'Unissued estimates and payment status are not included.'}</p></section>;
}
