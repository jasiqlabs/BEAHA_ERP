import {useEffect,useId,useLayoutEffect,useRef,useState} from 'react';
import type {ReactNode} from 'react';
import './searchable-select.css';

export type SelectOption={value:string;label:string};

type Props={
  id?:string;
  label:string;
  value:string;
  options:readonly SelectOption[];
  onChange:(value:string)=>void;
  disabled?:boolean;
  inline?:boolean;
  invalid?:boolean;
  describedBy?:string;
  placeholder?:string;
  leadingIcon?:ReactNode;
};

/** Reusable custom dropdown matching SearchableSelect UI/UX for static option lists. */
export function SelectDropdown({id:propId,label,value,options,onChange,disabled,inline,invalid,describedBy,placeholder,leadingIcon}:Props){
  const uid=useId(),id=propId??uid,panelId=uid+'-panel',labelId=uid+'-label';
  const root=useRef<HTMLDivElement>(null),trigger=useRef<HTMLButtonElement>(null);
  const [open,setOpen]=useState(false);
  const selected=options.find(o=>o.value===value);
  const display=selected?.label??placeholder??options[0]?.label??'';

  function close(restore=false){
    setOpen(false);
    if(restore)trigger.current?.focus({preventScroll:true});
  }
  function choose(next:string){
    onChange(next);
    close(true);
  }
  useEffect(()=>{if(disabled&&open)close();},[disabled,open]);
  useLayoutEffect(()=>{
    if(!open||!root.current)return;
    const box=root.current.getBoundingClientRect(),below=window.innerHeight-box.bottom-12,above=box.top-12;
    root.current.dataset.placement=below<220&&above>below?'above':'below';
    root.current.style.setProperty('--option-height',Math.max(96,Math.min(280,(below<220&&above>below?above:below)-20))+'px');
  },[open]);
  useEffect(()=>{
    if(!open)return;
    const outside=(e:PointerEvent)=>{if(!root.current?.contains(e.target as Node))close();};
    document.addEventListener('pointerdown',outside);
    const observer=new MutationObserver(()=>{if(document.documentElement.dataset.privateSuspended==='true')close();});
    observer.observe(document.documentElement,{attributes:true,attributeFilter:['data-private-suspended']});
    return()=>{observer.disconnect();document.removeEventListener('pointerdown',outside);};
  },[open]);
  function move(direction:number){
    const rows=Array.from(root.current?.querySelectorAll<HTMLButtonElement>('.searchable-select-option')??[]);
    if(!rows.length)return;
    const index=rows.indexOf(document.activeElement as HTMLButtonElement);
    rows[Math.max(0,Math.min(rows.length-1,index<0?(direction>0?0:rows.length-1):index+direction))]?.focus();
  }

  return (
    <div
      ref={root}
      className={inline?'searchable-select searchable-select-inline':'admin-field searchable-select'}
      onBlur={e=>{if(open&&e.relatedTarget&&!e.currentTarget.contains(e.relatedTarget))close();}}
      onKeyDown={e=>{
        if(!open)return;
        if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close(true);}
        else if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();move(e.key==='ArrowDown'?1:-1);}
      }}
    >
      <label id={labelId} htmlFor={id}>{label}</label>
      <button
        ref={trigger}
        id={id}
        type="button"
        className="admin-select searchable-select-trigger"
        aria-labelledby={labelId+' '+id+'-value'}
        aria-expanded={open}
        aria-invalid={invalid||undefined}
        aria-describedby={describedBy}
        aria-controls={open?panelId:undefined}
        disabled={disabled}
        onClick={()=>{if(open)close(true);else if(document.documentElement.dataset.privateSuspended!=='true')setOpen(true);}}
      >
        <span className="searchable-select-trigger-main">{leadingIcon&&<span className="searchable-select-leading" aria-hidden="true">{leadingIcon}</span>}<span id={id+'-value'}>{display}</span></span>
        <svg className="searchable-select-chevron" aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d={open?'m6 15 6-6 6 6':'m6 9 6 6 6-6'}/></svg>
      </button>
      {open&&(
        <div id={panelId} className="searchable-select-panel">
          <div className="searchable-select-options" aria-label={label+' options'}>
            {options.map(o=>(
              <button key={o.value} type="button" className="searchable-select-option" aria-pressed={o.value===value} onClick={()=>choose(o.value)}>{o.label}</button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
