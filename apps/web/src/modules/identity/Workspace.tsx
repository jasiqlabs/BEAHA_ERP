import {Fragment,useEffect,useLayoutEffect,useRef,useState,useSyncExternalStore} from 'react';
import {subscribeWorkspaceConnection,workspaceLiveConnected,notifyLocalWorkspace} from '../../shared/workspace-invalidation.ts';
import {WorkspaceIcon,navIcon,navDescription} from '../../shared/WorkspaceIcon.tsx';
import type {AuthMe} from '@beaha/contracts';
import {groupWorkspaceNavigation,workspaceMenuGroupExpanded,workspaceMenuNavigation,workspaceMenuSubgroup,workspaceMenuActivePath} from './workspace-navigation.ts';
import {recoveryWarning} from './recovery-warning.ts';
import './workspace.css';

export type Appearance='light'|'dark'|'system';
export function readAppearance():Appearance{
  try{const v=localStorage.getItem('beaha-appearance');return v==='dark'||v==='system'?v:'light';}catch{return 'light';}
}
export function applyAppearance(value:Appearance){
  document.documentElement.dataset.theme=value;
  try{localStorage.setItem('beaha-appearance',value);}catch{/* appearance remains usable without storage */}
}
type Props={me:AuthMe;path:string;appearance:Appearance;onAppearance:(a:Appearance)=>void;onNavigate:(path:string)=>void;onSignOut:()=>void;children?:React.ReactNode;workingLocation?:string;workingLocationId?:string;workingLocationType?:'BRANCH'|'WAREHOUSE';workingLocationFixed?:boolean;locationOverlay?:React.ReactNode};
export function Workspace({me,path,appearance,onAppearance,onNavigate,onSignOut,children,workingLocation,workingLocationId,workingLocationType,workingLocationFixed,locationOverlay}:Props){
  const [menu,setMenu]=useState(false),[collapsed,setCollapsed]=useState(false),[interrupted,setInterrupted]=useState(()=>recoveryWarning.hasInterrupted()),[recoveryChecked,setRecoveryChecked]=useState(false);
  useEffect(()=>{const update=()=>{setInterrupted(recoveryWarning.hasInterrupted());setRecoveryChecked(false);};const unsubscribe=recoveryWarning.subscribe(update);setInterrupted(recoveryWarning.hasInterrupted());return unsubscribe;},[]);
  const live=useSyncExternalStore(subscribeWorkspaceConnection,workspaceLiveConnected,()=>false);
  const [liveWarning,setLiveWarning]=useState(false);
  useEffect(()=>{setLiveWarning(false);if(live)return;const timeout=window.setTimeout(()=>setLiveWarning(true),3000);return()=>window.clearTimeout(timeout);},[live]);
  const drawer=useRef<HTMLDialogElement>(null),accountMenu=useRef<HTMLDetailsElement>(null);
  useEffect(()=>{
    const close=()=>{if(accountMenu.current)accountMenu.current.open=false;};
    const outside=(e:PointerEvent)=>{if(e.target instanceof Node&&!accountMenu.current?.contains(e.target))close();};
    const escape=(e:KeyboardEvent)=>{if(e.key==='Escape'&&accountMenu.current?.open){close();accountMenu.current.querySelector('summary')?.focus();}};
    const observer=new MutationObserver(()=>{if(document.documentElement.dataset.privateSuspended==='true')close();});
    observer.observe(document.documentElement,{attributes:true,attributeFilter:['data-private-suspended']});
    document.addEventListener('pointerdown',outside);document.addEventListener('keydown',escape);
    return()=>{observer.disconnect();document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',escape);};
  },[]);
  const [tablet,setTablet]=useState(()=>window.matchMedia('(min-width: 768px) and (max-width: 1023px)').matches);
  const [search,setSearch]=useState(''),[groupOverrides,setGroupOverrides]=useState<Record<string,boolean>>({});
  const previousPath=useRef(path),main=useRef<HTMLDivElement>(null),sidebarNav=useRef<HTMLElement>(null);
  // An actual location change must not carry an old menu search or collapsed groups into the next workspace.
  useLayoutEffect(()=>{setSearch('');setGroupOverrides({});if(sidebarNav.current)sidebarNav.current.scrollTop=0;},[workingLocationId]);
  useEffect(()=>{const mq=window.matchMedia('(min-width: 768px) and (max-width: 1023px)');const update=()=>setTablet(mq.matches);mq.addEventListener('change',update);update();return()=>mq.removeEventListener('change',update);},[]);
  useEffect(()=>{
    if(previousPath.current===path)return;
    previousPath.current=path;
    const root=document.documentElement;let frame=0;
    const focus=()=>{if(root.dataset.privateSuspended==='true')return;observer.disconnect();frame=window.requestAnimationFrame(()=>{
      if(root.dataset.privateSuspended==='true')return;
      const target=main.current?.querySelector<HTMLElement>('main h1')??main.current?.querySelector<HTMLElement>('main')??main.current;
      if(target){if(!target.hasAttribute('tabindex'))target.tabIndex=-1;target.focus({preventScroll:true});}
      window.scrollTo({top:0,behavior:'auto'});
    });};
    const observer=new MutationObserver(focus);observer.observe(root,{attributes:true,attributeFilter:['data-private-suspended']});focus();
    return()=>{observer.disconnect();if(frame)window.cancelAnimationFrame(frame);};
  },[path]);
  useEffect(()=>{
    const d=drawer.current;
    if(!menu){if(d?.open)d.close();return;}
    const root=document.documentElement;
    const suspend=()=>{if(root.dataset.privateSuspended==='true'){d?.close();setMenu(false);}};
    if(root.dataset.privateSuspended==='true'){setMenu(false);return;}
    if(d&&!d.open)d.showModal();
    const observer=new MutationObserver(suspend);
    observer.observe(root,{attributes:true,attributeFilter:['data-private-suspended']});
    return()=>observer.disconnect();
  },[menu]);
  useEffect(()=>{const mq=window.matchMedia('(min-width: 1024px)');const close=()=>{if(mq.matches)setMenu(false);};mq.addEventListener('change',close);return()=>mq.removeEventListener('change',close);},[]);
  useEffect(()=>{setMenu(false);setSearch('');if(accountMenu.current)accountMenu.current.open=false;},[path]);
  const authorizedRoots=groupWorkspaceNavigation(me.navigation,me.deliveredActions).flatMap(g=>g.items);
  const groups=groupWorkspaceNavigation(workspaceMenuNavigation(me.navigation,me.deliveredActions),me.deliveredActions),nav=groups.flatMap(g=>g.items);
  const profile=path==='/profile',home=path==='/home';
  const saleDetail=/^\/sales\/[0-9a-f-]{36}(\/receipts)?$/i.exec(path);
  const allowed=(saleDetail&&me.deliveredActions.includes(saleDetail[1]?'sales.receipt.view':'sales.invoice.view'))||authorizedRoots.some(n=>path===n.path||path.startsWith(n.path+'/'))||(me.deliveredActions.includes('discounts.coupons.usage_view')&&/^\/coupons\/[0-9a-f-]{36}\/usage$/i.test(path));
  function go(to:string){setMenu(false);if(accountMenu.current)accountMenu.current.open=false;onNavigate(to);}
  const menuPath=workspaceMenuActivePath(path,me.deliveredActions);
  const activeNav=nav.filter(n=>menuPath===n.path||menuPath.startsWith(n.path+'/')).sort((a,b)=>b.path.length-a.path.length)[0]??authorizedRoots.filter(n=>path===n.path||path.startsWith(n.path+'/')).sort((a,b)=>b.path.length-a.path.length)[0];
  const activeGroup=groups.find(g=>g.items.some(n=>n.path===activeNav?.path));
  const activeSub=activeNav?workspaceMenuSubgroup(activeNav.path):'';
  useEffect(()=>{if(activeGroup)setGroupOverrides(v=>{const subKey='sub:'+activeGroup.label+'|'+activeSub;const stock=activeGroup.label==='Stock & purchasing'&&!!activeSub;if(v[activeGroup.label]===true&&(!stock||v[subKey]===true))return v;return {...v,[activeGroup.label]:true,...(stock?{[subKey]:true}:{})};});},[activeGroup?.label,activeSub,path]);
  const currentTitle=home?'Workspace':profile?'My profile':saleDetail?(saleDetail[1]?'Recorded receipts':'Recorded invoice'):path==='/reports'?'Dashboard':path==='/reports/catalog'?'Reports':activeNav?.label??'Workspace';
  const compact=tablet||collapsed;
  const query=search.trim().toLocaleLowerCase();
  function links(rail:boolean){
    const visible=rail||!query?groups:groups.map(g=>({...g,items:g.items.filter(n=>(g.label+' '+workspaceMenuSubgroup(n.path)+' '+n.label+' '+navDescription(n.path)).toLocaleLowerCase().includes(query))})).filter(g=>g.items.length);
    return <>{!rail&&<div className="workspace-nav-search"><WorkspaceIcon name="search"/><input type="search" aria-label="Find a menu" placeholder="Find a menu" value={search} onChange={e=>setSearch(e.target.value)}/></div>}<div className="workspace-nav-section"><button type="button" className={home?'selected':''} aria-label="Home" title="Home" aria-current={home?'page':undefined} onClick={()=>go('/home')}><WorkspaceIcon name="home"/><span className="nav-label">Home</span></button></div>{visible.map(g=>{
      const expanded=workspaceMenuGroupExpanded(rail,query,groupOverrides[g.label]);
      return <div className="workspace-nav-section" key={g.label}>{!rail&&<button type="button" className="workspace-group-toggle" aria-expanded={expanded} disabled={!!query} onClick={()=>setGroupOverrides(v=>({...v,[g.label]:!expanded}))}><span>{g.label}</span><WorkspaceIcon name={expanded?'chevronDown':'chevron'}/></button>}{expanded&&g.items.map((n,i)=>{
       const subgroup=workspaceMenuSubgroup(n.path),first=!!subgroup&&(i===0||workspaceMenuSubgroup(g.items[i-1].path)!==subgroup),stock=g.label==='Stock & purchasing'&&!!subgroup,subKey='sub:'+g.label+'|'+subgroup,subExpanded=workspaceMenuGroupExpanded(rail,query,groupOverrides[subKey]);
       return <Fragment key={n.path}>{!rail&&first&&(stock?<button type="button" className="workspace-subgroup-toggle" aria-expanded={subExpanded} disabled={!!query} onClick={()=>setGroupOverrides(v=>({...v,[subKey]:!subExpanded}))}><span>{subgroup}</span><WorkspaceIcon name={subExpanded?'chevronDown':'chevron'}/></button>:<span className="workspace-nav-subheading">{subgroup}</span>)}{(!stock||subExpanded)&&<button type="button" className={(activeNav?.path===n.path?'selected':'')+(subgroup?' workspace-nav-subitem':'')} aria-current={activeNav?.path===n.path?'page':undefined} aria-label={n.label} title={n.label} onClick={()=>go(n.path)}><WorkspaceIcon name={navIcon(n.path)}/><span className="nav-label">{n.label}</span></button>}</Fragment>;
      })}</div>;
    })}{!rail&&query&&!visible.length&&<p className="workspace-nav-empty" role="status">No matching menus.</p>}</>;
  }
  const brand=<div className="workspace-brand"><span className="workspace-brand-mark"><WorkspaceIcon name="brand"/></span><span className="nav-label">BEAHA ERP<small>Retail management</small></span></div>;
  const initials=me.user.name.trim().split(/\s+/).slice(0,2).map(x=>x[0]?.toUpperCase()).join('');
  const account=<button type="button" className="workspace-account" aria-label="My profile" title="My profile" onClick={()=>go('/profile')}><span className="workspace-avatar" aria-hidden="true">{initials||<WorkspaceIcon name="user"/>}</span><span className="nav-label"><strong>{me.user.name}</strong><small>My account</small></span></button>;
  return <div className={'workspace'+(collapsed?' workspace-collapsed':'')+(path==='/employee-portal'||path==='/employees'||path.startsWith('/employees/')?' employee-workspace':'')}>
    <a className="workspace-skip" href="#workspace-main" onClick={e=>{e.preventDefault();const target=main.current?.querySelector<HTMLElement>('main h1')??main.current;if(target){target.tabIndex=-1;target.focus();}}}>Skip to content</a><aside className="workspace-sidebar">{brand}<nav ref={sidebarNav} aria-label="Main navigation">{links(compact)}</nav>{account}</aside>
    <div className="workspace-main" ref={main} tabIndex={-1} id="workspace-main">
      <header className="workspace-header"><button type="button" className="workspace-menu" aria-label="Open navigation" aria-expanded={menu} aria-controls="mobile-navigation" onClick={()=>setMenu(true)}><WorkspaceIcon name="menu"/></button><button type="button" className="workspace-collapse" aria-label={collapsed?'Expand sidebar':'Collapse sidebar'} aria-expanded={!collapsed} onClick={()=>setCollapsed(v=>!v)}><WorkspaceIcon name="menu"/></button><div className="workspace-header-title" title={currentTitle}>{activeGroup&&<small className="workspace-header-context">{activeGroup.label}</small>}<strong>{currentTitle}</strong>{activeNav&&path!==activeNav.path&&<button type="button" className="workspace-parent-link" onClick={()=>go(activeNav.path)} aria-label={'Return to '+activeNav.label}><WorkspaceIcon name="chevron"/>Return to {activeNav.label}</button>}</div><div className="workspace-header-actions">{me.deliveredActions.includes('locations.context')&&(workingLocationFixed&&workingLocation?<span className="working-location-label working-location-fixed" title={(workingLocationType==='WAREHOUSE'?'Warehouse: ':'Branch: ')+workingLocation+' · Fixed'}><WorkspaceIcon name="location"/><span>{(workingLocationType==='WAREHOUSE'?'Warehouse: ':'Branch: ')+workingLocation} · Fixed</span></span>:<button className="text-button working-location-label" aria-haspopup="dialog" aria-expanded={!!locationOverlay} aria-label={workingLocation?(workingLocationType==='WAREHOUSE'?'Working warehouse: ':'Working branch: ')+workingLocation:'Choose working location'} title={workingLocation?(workingLocationType==='WAREHOUSE'?'Warehouse: ':'Branch: ')+workingLocation:'Choose location'} onClick={()=>go('/working-location')}><WorkspaceIcon name="location"/><span>{workingLocation?(workingLocationType==='WAREHOUSE'?'Warehouse: ':'Branch: ')+workingLocation:'Choose location'}</span><WorkspaceIcon name="chevronDown"/></button>)}<details ref={accountMenu} className="workspace-account-menu"><summary className="workspace-profile-action" aria-label="Account options"><span className="workspace-avatar" aria-hidden="true">{initials||<WorkspaceIcon name="user"/>}</span><span className="workspace-account-label">Account</span><WorkspaceIcon name="chevronDown"/></summary><div className="workspace-account-popover"><div className="workspace-account-identity"><strong>{me.user.name}</strong><small>{me.user.roleName}</small></div><button type="button" onClick={()=>go('/profile')}><WorkspaceIcon name="user"/>My profile</button><button type="button" onClick={()=>{if(accountMenu.current)accountMenu.current.open=false;onSignOut();}}>Sign out</button></div></details></div></header>
      <dialog ref={drawer} id="mobile-navigation" className="workspace-drawer" aria-label="Navigation" onClose={()=>setMenu(false)} onCancel={()=>setMenu(false)} onClick={e=>{if(e.target===e.currentTarget)setMenu(false);}}>{menu&&<div className="workspace-drawer-inner"><div className="drawer-heading">{brand}<button type="button" aria-label="Close navigation" className="workspace-menu drawer-close" onClick={()=>setMenu(false)}><WorkspaceIcon name="close"/></button></div><nav aria-label="Mobile navigation">{links(false)}</nav>{account}</div>}</dialog>
      {locationOverlay}
      {liveWarning&&<div className="workspace-live-warning"><span role="status">Live updates are temporarily unavailable. Request a refresh of supported lists, or use the page’s refresh action before proceeding.</span><button type="button" className="secondary-button" onClick={()=>notifyLocalWorkspace('read')}><WorkspaceIcon name="refresh"/>Request refresh</button></div>}
      {interrupted&&<section className="workspace-recovery-warning" aria-label="Unconfirmed previous change"><div><strong role="alert">Resolve your previous unconfirmed change</strong><p>New submissions are paused in this tab. Check the original record or transaction history; if the outcome cannot be established, ask an authorized administrator. Do not enter the same transaction again while its outcome is unknown.</p><label><input type="checkbox" checked={recoveryChecked} onChange={e=>setRecoveryChecked(e.target.checked)}/> I checked the original change and established its outcome.</label></div><button type="button" className="secondary-button" disabled={!recoveryChecked} onClick={()=>recoveryWarning.acknowledge(recoveryChecked)}>Continue after review</button></section>}
      {home?<><main className="workspace-content"><div className="workspace-welcome"><div><h1>Workspace</h1><p className="workspace-subtitle">Welcome, {me.user.name}</p><span className="workspace-role-label">{me.user.roleName}</span></div>{nav.some(n=>n.path==='/reports')&&<button type="button" className="primary-button workspace-dashboard-link" onClick={()=>go('/reports')}><WorkspaceIcon name="chart"/>Open dashboard</button>}</div>
        {nav.length?<div className="workspace-feature-sections">{groups.map(g=><section className="workspace-feature-section" key={g.label} aria-label={g.label}><h2>{g.label}</h2><div className="workspace-feature-grid">{g.items.map(n=><button type="button" className="workspace-feature" key={n.path} onClick={()=>go(n.path)}><span className="feature-icon"><WorkspaceIcon name={navIcon(n.path)}/></span><span className="feature-copy"><strong>{n.label}</strong><span className="feature-description">{navDescription(n.path)}</span></span><span className="feature-arrow"><WorkspaceIcon name="chevron"/></span></button>)}</div></section>)}</div>:<section className="workspace-card" aria-label="Available features"><p className="workspace-empty">{me.user.roleName==='Master Admin'?'No administrative features available yet.':'No operational access is available yet. If you need additional access, contact your administrator.'}</p></section>}
        {nav.length>0&&<p className="workspace-note">Only features permitted by your current role are displayed. Switching location changes the working scope, not your role permissions. Contact your administrator if you need another module.</p>}
      </main></>:profile?<><main className="workspace-content"><h1>My profile</h1><p className="workspace-subtitle">Your own account details</p>
        <section className="workspace-card profile-card" aria-label="Own profile">
          <dl><dt>Name</dt><dd>{me.user.name}</dd><dt>Mobile number</dt><dd>{me.user.mobileDisplay}</dd><dt>Role</dt><dd>{me.user.roleName}</dd></dl>
          <div className="profile-label" id="appearance-label">Appearance</div><div className="appearance-options" role="group" aria-labelledby="appearance-label">{(['light','dark','system'] as const).map(a=><button type="button" key={a} aria-pressed={appearance===a} onClick={()=>onAppearance(a)}>{a[0].toUpperCase()+a.slice(1)}</button>)}</div>
        </section><p className="workspace-note">{appearance==='system'?'System uses your device appearance.':'Appearance only is saved on this device.'}</p>
      </main><footer className="workspace-footer"><button className="primary-button" onClick={onSignOut}>Sign out</button></footer></>:allowed&&children?children:<main className="workspace-content"><h1>Page unavailable</h1><div className="workspace-card"><p role="alert">You do not have access to this page. Contact your administrator if you need access.</p><button className="text-button" onClick={()=>go('/home')}>Return to workspace</button></div></main>}
    </div>
  </div>;
}
