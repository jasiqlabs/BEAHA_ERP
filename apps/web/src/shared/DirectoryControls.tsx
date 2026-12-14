import {useId} from 'react';
import './directory-summary.css';
export type DirectorySort='asc'|'desc';
export type DirectoryLimit=10|25|50;
export function DirectoryControls({sort,limit,onSort,onLimit,busy}:{sort?:DirectorySort;limit:DirectoryLimit;onSort?:(v:DirectorySort)=>void;onLimit:(v:DirectoryLimit)=>void;busy:boolean}){
 const sortId=useId(),limitId=useId();
 return <div className="directory-controls" aria-label={sort&&onSort?'Directory ordering and page size':'Directory page size'}>{sort&&onSort&&<div><label htmlFor={sortId}>Name order</label><select id={sortId} className="admin-select" value={sort} disabled={busy} onChange={e=>onSort(e.target.value==='desc'?'desc':'asc')}><option value="asc">A–Z</option><option value="desc">Z–A</option></select></div>}<div><label htmlFor={limitId}>Rows per page</label><select id={limitId} className="admin-select" value={limit} disabled={busy} onChange={e=>{const n=Number(e.target.value);if(n===10||n===25||n===50)onLimit(n);}}><option value={10}>10</option><option value={25}>25</option><option value={50}>50</option></select></div></div>;
}
