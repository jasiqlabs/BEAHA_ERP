import {useEffect,useId,useLayoutEffect,useRef,useState} from 'react';
import type {ReactNode} from 'react';
import {SEARCH_DELAY_MS} from './use-debounced-search.ts';
import {useViewStore} from './view-preferences.tsx';
import './searchable-select.css';

type Option={id:string;name:string};
type Page<T>={items:T[];nextCursor:string|null;hasMore?:boolean};
type Props<T extends Option>={id?:string;label:string;value:string;placeholder:string;searchPlaceholder?:string;disabled?:boolean;load:(search:string,cursor:string|null)=>Promise<Page<T>>;onChange:(id:string,option?:T)=>void;onError?:(error:unknown)=>void;errorMessage?:(error:unknown)=>string;optionLabel?:(option:T)=>string;optionGroup?:(option:T)=>string;optionContent?:(option:T)=>ReactNode;leadingIcon?:ReactNode;onSearchChange?:(query:string)=>void;selectedLabel?:string;clearLabel?:string;minSearchLength?:number;invalid?:boolean;describedBy?:string};

/** A single field with search inside its dropdown. Results are scoped server reads,
 * never a persistent cache; stale responses cannot replace current options. */
export function SearchableSelect<T extends Option>(props:Props<T>){
 const {value,disabled,label,placeholder,clearLabel,selectedLabel}=props;
 const scope=useViewStore();
 const uid=useId(),id=props.id??uid,panelId=uid+'-panel',labelId=uid+'-label';
 const root=useRef<HTMLDivElement>(null),trigger=useRef<HTMLButtonElement>(null),input=useRef<HTMLInputElement>(null),seq=useRef(0),latest=useRef(props);
 const [open,setOpen]=useState(false),[search,setSearch]=useState(''),[selected,setSelected]=useState<T|undefined>(),[result,setResult]=useState<{query:string;items:T[];next:string|null;hasMore?:boolean}|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState<string|null>(null),[retry,setRetry]=useState(0);
 useLayoutEffect(()=>{latest.current=props;},[props]);
 const term=search.trim(),needsInput=term.length<(props.minSearchLength??0),current=result?.query===term?result:null;
 const display=selected?.id===value?(props.optionLabel?.(selected)??selected.name):selectedLabel??current?.items.find(row=>row.id===value)?.name;
 function close(restore=false){seq.current++;setOpen(false);setResult(null);setError(null);setBusy(false);if(restore)trigger.current?.focus({preventScroll:true});}
 function choose(row?:T){setSelected(row);props.onChange(row?.id??'',row);close(true);}
 function request(query:string,cursor:string|null){
  const token=++seq.current;setBusy(true);setError(null);
  void latest.current.load(query,cursor).then(page=>{if(token!==seq.current)return;setResult(old=>({query,items:cursor&&old?.query===query?[...new Map([...old.items,...page.items].map(row=>[row.id,row])).values()]:page.items,next:page.nextCursor,hasMore:page.hasMore}));}).catch(e=>{if(token!==seq.current)return;setResult(null);setSelected(undefined);setError(latest.current.errorMessage?.(e)??'Unable to load options. Try again.');latest.current.onError?.(e);}).finally(()=>{if(token===seq.current)setBusy(false);});
 }
 useEffect(()=>{
  if(!open||disabled)return;
  setResult(null);setError(null);setBusy(!needsInput);
  if(needsInput)return;
  const timer=setTimeout(()=>request(term,null),term?SEARCH_DELAY_MS:0);
  return()=>{clearTimeout(timer);seq.current++;};
 },[open,term,disabled,retry,needsInput]);
 useLayoutEffect(()=>{close();setSelected(undefined);setSearch('');},[scope]);
 useEffect(()=>{if(disabled&&open)close();},[disabled,open]);
 useLayoutEffect(()=>{if(!open||!root.current)return;const box=root.current.getBoundingClientRect(),below=window.innerHeight-box.bottom-12,above=box.top-12;root.current.dataset.placement=below<220&&above>below?'above':'below';root.current.style.setProperty('--option-height',Math.max(96,Math.min(280,(below<220&&above>below?above:below)-72))+'px');},[open]);
 useEffect(()=>{if(!open)return;input.current?.focus({preventScroll:true});const outside=(e:PointerEvent)=>{if(!root.current?.contains(e.target as Node))close();};document.addEventListener('pointerdown',outside);const observer=new MutationObserver(()=>{if(document.documentElement.dataset.privateSuspended==='true')close();});observer.observe(document.documentElement,{attributes:true,attributeFilter:['data-private-suspended']});return()=>{observer.disconnect();document.removeEventListener('pointerdown',outside);};},[open]);
 function changeSearch(value:string){setSearch(value);latest.current.onSearchChange?.(value);if(value.trim()===term)return;seq.current++;setError(null);setResult(null);setBusy(true);}
 function optionRow(row:T){return <button key={row.id} type="button" className="searchable-select-option" aria-pressed={row.id===value} onClick={()=>choose(row)}>{props.optionContent?.(row)??props.optionLabel?.(row)??row.name}</button>;}
 const groups=new Map<string,T[]>();if(props.optionGroup)for(const row of current?.items??[]){const group=props.optionGroup(row);const items=groups.get(group);if(items)items.push(row);else groups.set(group,[row]);}
 function move(direction:number){const rows=Array.from(root.current?.querySelectorAll<HTMLButtonElement>('.searchable-select-option')??[]);if(!rows.length)return;const index=rows.indexOf(document.activeElement as HTMLButtonElement);rows[Math.max(0,Math.min(rows.length-1,index<0?(direction>0?0:rows.length-1):index+direction))]?.focus();}
 return <div ref={root} className="admin-field searchable-select" onBlur={e=>{if(open&&e.relatedTarget&&!e.currentTarget.contains(e.relatedTarget))close();}} onKeyDown={e=>{if(!open)return;if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close(true);}else if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();move(e.key==='ArrowDown'?1:-1);}else if(e.key==='Enter'&&e.target===input.current){e.preventDefault();}}}><label id={labelId} htmlFor={id}>{label}</label><button ref={trigger} id={id} type="button" className="admin-select searchable-select-trigger" aria-labelledby={labelId+' '+id+'-value'} aria-expanded={open} aria-invalid={props.invalid||undefined} aria-describedby={props.describedBy} aria-controls={open?panelId:undefined} disabled={disabled} onClick={()=>{if(open)close(true);else if(document.documentElement.dataset.privateSuspended!=='true'){setSearch('');latest.current.onSearchChange?.('');setOpen(true);}}}><span className="searchable-select-trigger-main">{props.leadingIcon&&<span className="searchable-select-leading" aria-hidden="true">{props.leadingIcon}</span>}<span id={id+'-value'}>{value?display??'Previously selected option':placeholder}</span></span><svg className="searchable-select-chevron" aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d={open?'m6 15 6-6 6 6':'m6 9 6 6 6-6'}/></svg></button>
 {open&&<div id={panelId} className="searchable-select-panel"><div className="searchable-select-search"><div className="searchable-select-search-wrap"><svg className="searchable-select-search-icon" aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><circle cx="10" cy="10" r="6"/><path d="m15 15 6 6"/></svg><input ref={input} className="admin-input" aria-label={'Search '+label.toLowerCase()} placeholder={props.searchPlaceholder??'Type to search…'} value={search} maxLength={120} autoComplete="off" onChange={e=>changeSearch(e.target.value)}/></div></div><div className="searchable-select-options" aria-label={label+' options'} aria-busy={busy}>
 {clearLabel&&<button type="button" className="searchable-select-option" aria-pressed={!value} onClick={()=>choose()}>{clearLabel}</button>}
 {error?<div className="searchable-select-state" role="alert">{error}<button type="button" className="text-button" onClick={()=>setRetry(n=>n+1)}>Retry</button></div>:needsInput?<p className="searchable-select-state" role="status">Type to search for options.</p>:busy&&!current?<p className="searchable-select-state" role="status">Searching…</p>:current?.items.length===0?<p className="searchable-select-state" role="status">No matching options.</p>:null}
 {props.optionGroup?Array.from(groups,([group,rows])=><div key={group} className="searchable-select-group" role="group" aria-label={group}><div className="searchable-select-group-label">{group}</div>{rows.map(optionRow)}</div>):current?.items.map(optionRow)}
 {current?.hasMore&&!current.next&&<p className="searchable-select-state">More matches available. Narrow your search.</p>}
 {current?.next&&<button type="button" className="searchable-select-more text-button" disabled={busy} onClick={()=>request(term,current.next)}> {busy?'Loading…':'Load more options'}</button>}</div></div>}</div>;
}
