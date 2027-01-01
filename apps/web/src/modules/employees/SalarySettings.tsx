import {WorkspaceIcon} from '../../shared/WorkspaceIcon.tsx';
import type {EmployeeSalarySettings} from '@beaha/contracts';
import {Field,ReadField} from '../identity/AdminShared.tsx';
import type {Notice} from '../identity/AdminShared.tsx';
import {minorDisplay} from './salary-settings.ts';
import type {SalaryFields} from './salary-settings.ts';
import './employees.css';
type Props={embedded?:boolean;enabled:boolean;onEnabled:(v:boolean)=>void;fields:SalaryFields;onFields:(v:SalaryFields)=>void;disabled?:boolean;error?:Notice|null;existing?:EmployeeSalarySettings|null};
export function SalarySettingsForm({embedded=false,enabled,onEnabled,fields,onFields,disabled,error,existing}:Props){
 return <section className={embedded?"people-form-section employee-salary":"workspace-card admin-form employee-salary"}><h2>Salary &amp; attendance settings</h2><p className="employee-help">Confidential employee settings. Salary calculation follows approved payroll rules.</p><label className="admin-check"><input type="checkbox" checked={enabled} onChange={e=>onEnabled(e.target.checked)} disabled={disabled}/>{existing?'Update salary settings':'Configure salary settings'}</label>
 {enabled?<div className="employee-salary-grid">
 <Field id="baseMonthlyMinor" label="Base monthly salary (₹)" error={error}><input className="admin-input" aria-invalid={error?.field==='baseMonthlyMinor'} id="baseMonthlyMinor" inputMode="decimal" value={fields.salary} maxLength={20} disabled={disabled} onChange={e=>onFields({...fields,salary:e.target.value})}/></Field>
 <Field id="deductionBasisPoints" label="Salary deduction (%)" error={error}><input className="admin-input" aria-invalid={error?.field==='deductionBasisPoints'} id="deductionBasisPoints" inputMode="decimal" value={fields.percentage} maxLength={6} disabled={disabled} onChange={e=>onFields({...fields,percentage:e.target.value})}/></Field>
 <Field id="workingStart" label="Working start time" error={error}><input className="admin-input" aria-invalid={error?.field==='workingStart'} id="workingStart" type="time" step={60} value={fields.workingStart} disabled={disabled} onChange={e=>onFields({...fields,workingStart:e.target.value})}/></Field>
 <Field id="allowedAbsenceDays" label="Allowed absences per month (days)" error={error}><input className="admin-input" aria-invalid={error?.field==='allowedAbsenceDays'} id="allowedAbsenceDays" inputMode="numeric" value={fields.days} maxLength={2} disabled={disabled} onChange={e=>onFields({...fields,days:e.target.value})}/></Field>
 </div>:<div className="people-info-callout" role="note"><WorkspaceIcon name="info"/><span>{existing?'Existing settings will remain unchanged.':'Salary settings can be configured later.'}</span></div>}</section>;
}
export function SalarySettingsDetail({settings}:{settings:EmployeeSalarySettings|null}){
 return <section className="workspace-card admin-form employee-salary"><h2>Salary &amp; attendance settings</h2>{settings?<div className="employee-salary-grid"><ReadField label="Base monthly salary" value={'₹'+minorDisplay(settings.baseMonthlyMinor)}/><ReadField label="Salary deduction" value={minorDisplay(String(settings.deductionBasisPoints))+'%'}/><ReadField label="Working start time" value={settings.workingStart}/><ReadField label="Allowed absences per month" value={String(settings.allowedAbsenceDays)+' days'}/></div>:<p className="employee-help">Not configured</p>}</section>;
}
