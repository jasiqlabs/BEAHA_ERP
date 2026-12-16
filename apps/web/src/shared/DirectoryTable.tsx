import {Fragment} from 'react';
import type {ReactNode} from 'react';
import './directory.css';

export type DirectoryColumn<T>={key:string;label:string;render:(record:T)=>ReactNode;primary?:boolean;numeric?:boolean};
export type RecordTone='success'|'danger'|'warning'|'neutral';
export function RecordStatusBadge({label,tone}:{label:string;tone:RecordTone}){return <span className={'record-status '+(tone==='success'?'record-active':tone==='neutral'?'record-inactive':'record-'+tone)}><span aria-hidden="true"/>{label}</span>;}
export function StatusBadge({active}:{active:boolean}){return <RecordStatusBadge label={active?'Active':'Inactive'} tone={active?'success':'neutral'}/>;}
/** Same enterprise name/action pattern; use a link-like button only when the caller has a real action. */
export function DirectoryRecordName({name,detail,onOpen,avatar=false}:{name:string;detail?:string;onOpen?:()=>void;avatar?:boolean}){
 const contents=<>{avatar&&<span className="enterprise-avatar" aria-hidden="true">{name.trim().split(/\s+/).slice(0,2).map(n=>n[0]).join('').toUpperCase()}</span>}<span className="directory-record-label">{name}{detail&&<small className="directory-secondary">{detail}</small>}</span></>;
 return onOpen?<button type="button" className="enterprise-record-name" onClick={onOpen}>{contents}</button>:<span className="enterprise-record-name directory-record-static">{contents}</span>;
}
export function DirectoryRowAction({label,onClick}:{label:string;onClick:()=>void}){return <button type="button" className="text-button enterprise-record-open" onClick={onClick}>{label}</button>;}
const columnClass=(key:string)=>key==='actions'?' directory-actions':key==='mobile'?' directory-mobile-number':key==='status'?' directory-status':'';
export function DirectoryTable<T extends {id:string}>({label,rows,columns,children,expanded}:{label:string;rows:readonly T[];columns:readonly DirectoryColumn<T>[];children?:ReactNode;expanded?:{id:string;content:ReactNode}}){
 return <section className="workspace-card directory-panel"><table role="table" className="directory-table" aria-label={label}><thead role="rowgroup"><tr role="row">{columns.map(c=><th key={c.key} role="columnheader" scope="col" className={[c.numeric&&'directory-number',columnClass(c.key).trim()].filter(Boolean).join(' ') || undefined}>{c.label}</th>)}</tr></thead><tbody role="rowgroup">{rows.map(record=><Fragment key={record.id}><tr role="row">{columns.map(c=><td role="cell" key={c.key} className={[c.primary&&'directory-primary',c.numeric&&'directory-number',columnClass(c.key).trim()].filter(Boolean).join(' ') || undefined}><span className="directory-mobile-label" aria-hidden="true">{c.label}</span><div className="directory-value">{c.render(record)}</div></td>)}</tr>{expanded?.id===record.id&&<tr className="directory-expanded-row" role="row"><td role="cell" colSpan={columns.length}>{expanded.content}</td></tr>}</Fragment>)}</tbody></table>{children}</section>;
}
