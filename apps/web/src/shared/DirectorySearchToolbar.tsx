import {useId} from 'react';
import type {ReactNode} from 'react';
import './directory-summary.css';

/** Controlled search. The owning screen retains debounce, cursor and permission handling. */
export function DirectorySearchToolbar({value,onChange,onCommit,placeholder='Search employees',children,showSearch=true}:{value:string;onChange:(value:string)=>void;onCommit:()=>void;placeholder?:string;children?:ReactNode;showSearch?:boolean}){
 const searchId=useId();
 return <form className="enterprise-filter-panel directory-search-toolbar" onSubmit={e=>{e.preventDefault();if(showSearch)onCommit();}}>
  {showSearch&&<div className="enterprise-filter-grid directory-search-field"><div className="admin-field"><label htmlFor={searchId}>{placeholder}</label><input id={searchId} className="admin-input" placeholder={placeholder} value={value} maxLength={120} onChange={e=>onChange(e.target.value)}/></div></div>}
  {children&&<div className="directory-search-actions">{children}</div>}
 </form>;
}
