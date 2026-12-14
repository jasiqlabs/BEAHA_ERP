import type {IssuedPayrollSummary as Summary} from '@beaha/contracts';
import {SummaryCards} from '../../shared/DirectorySummary.tsx';
import {aggregateMoney} from './payroll-api.ts';

export function IssuedPayrollSummary({summary,busy,matching}:{summary?:Summary;busy:boolean;matching:boolean}){
 return <SummaryCards label="Issued payroll totals" busy={busy} cards={[
  {key:'count',label:'Issued payslips',value:summary?.count,icon:'receipt',tone:'primary'},
  {key:'gross',label:'Issued gross',value:summary&&aggregateMoney(summary.grossMinor),icon:'wallet',tone:'primary'},
  {key:'deduction',label:'Issued deductions',value:summary&&aggregateMoney(summary.deductionMinor),icon:'book',tone:'warning'},
  {key:'net',label:'Issued net payable',value:summary&&aggregateMoney(summary.netMinor),icon:'cash',tone:'success'}
 ]} caption={busy?'Loading totals…':!summary?'Totals unavailable. Refresh to try again.':(matching?'Matching issued payslips across all pages.':'All issued payslips for the selected workplace and period, independent of name search.')+' Unissued estimates and payment status are not included.'}/>;
}
