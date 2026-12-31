import {useId} from 'react';
import {SelectDropdown} from './SelectDropdown.tsx';
import './directory-summary.css';
export type DirectorySort='asc'|'desc';
export type DirectoryLimit=10|25|50;
const sortOptions=[{value:'asc',label:'A–Z'},{value:'desc',label:'Z–A'}] as const;
const limitOptions=[{value:'10',label:'10'},{value:'25',label:'25'},{value:'50',label:'50'}] as const;
export function DirectoryControls({sort,limit,onSort,onLimit,busy}:{sort?:DirectorySort;limit:DirectoryLimit;onSort?:(v:DirectorySort)=>void;onLimit:(v:DirectoryLimit)=>void;busy:boolean}){
 const sortId=useId(),limitId=useId();
 return <div className="directory-controls" aria-label={sort&&onSort?'Directory ordering and page size':'Directory page size'}>{sort&&onSort&&<SelectDropdown inline id={sortId} label="Name order" value={sort} options={sortOptions} disabled={busy} onChange={v=>onSort(v==='desc'?'desc':'asc')}/>}<SelectDropdown inline id={limitId} label="Rows per page" value={String(limit)} options={limitOptions} disabled={busy} onChange={v=>{const n=Number(v);if(n===10||n===25||n===50)onLimit(n);}}/></div>;
}
