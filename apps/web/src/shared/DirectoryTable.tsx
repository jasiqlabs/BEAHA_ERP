import type {ReactNode} from 'react';
import './directory.css';

export type DirectoryColumn<T>={key:string;label:string;render:(record:T)=>ReactNode;primary?:boolean;numeric?:boolean};
export function StatusBadge({active}:{active:boolean}){return <span className={'record-status '+(active?'record-active':'record-inactive')}><span aria-hidden="true"/>{active?'Active':'Inactive'}</span>;}
const columnClass=(key:string)=>key==='actions'?' directory-actions':key==='mobile'?' directory-mobile-number':key==='status'?' directory-status':'';
export function DirectoryTable<T extends {id:string}>({label,rows,columns,children}:{label:string;rows:readonly T[];columns:readonly DirectoryColumn<T>[];children?:ReactNode}){
 return <section className="workspace-card directory-panel"><table role="table" className="directory-table" aria-label={label}><thead role="rowgroup"><tr role="row">{columns.map(c=><th key={c.key} role="columnheader" scope="col" className={[c.numeric&&'directory-number',columnClass(c.key).trim()].filter(Boolean).join(' ') || undefined}>{c.label}</th>)}</tr></thead><tbody role="rowgroup">{rows.map(record=><tr role="row" key={record.id}>{columns.map(c=><td role="cell" key={c.key} className={[c.primary&&'directory-primary',c.numeric&&'directory-number',columnClass(c.key).trim()].filter(Boolean).join(' ') || undefined}><span className="directory-mobile-label" aria-hidden="true">{c.label}</span><div className="directory-value">{c.render(record)}</div></td>)}</tr>)}</tbody></table>{children}</section>;
}
