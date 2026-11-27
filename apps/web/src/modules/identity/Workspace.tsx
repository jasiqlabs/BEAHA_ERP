import {useState} from 'react';
import type {AuthMe} from '@beaha/contracts';
import './workspace.css';

export type Appearance='light'|'dark'|'system';
export function readAppearance():Appearance{
  try{const v=localStorage.getItem('beaha-appearance');return v==='dark'||v==='system'?v:'light';}catch{return 'light';}
}
export function applyAppearance(value:Appearance){
  document.documentElement.dataset.theme=value;
  try{localStorage.setItem('beaha-appearance',value);}catch{/* appearance remains usable without storage */}
}
type Props={me:AuthMe;path:string;appearance:Appearance;onAppearance:(a:Appearance)=>void;onNavigate:(path:string)=>void;onSignOut:()=>void;children?:React.ReactNode;workingLocation?:string};
export function Workspace({me,path,appearance,onAppearance,onNavigate,onSignOut,children,workingLocation}:Props){
  const [menu,setMenu]=useState(false);
  const nav=me.navigation.filter(n=>n.allowedActions.length>0&&n.allowedActions.every(a=>me.deliveredActions.includes(a)));
  const profile=path==='/profile',home=path==='/home';
  const allowed=nav.some(n=>path===n.path||path.startsWith(n.path+'/'));
  function go(to:string){setMenu(false);onNavigate(to);}
  const links=<><button className={home?'selected':''} aria-current={home?'page':undefined} onClick={()=>go('/home')}>Home</button>{nav.map(n=><button key={n.path} className={path===n.path||path.startsWith(n.path+'/')?'selected':''} onClick={()=>go(n.path)}>{n.label}</button>)}</>;
  return <div className={'workspace'+(path==='/employee-portal'||path==='/employees'||path.startsWith('/employees/')?' employee-workspace':'')}>
    <aside className="workspace-sidebar"><div className="workspace-brand"><span>BEAHA ERP</span><span className="brand-short">BEAHA</span></div><nav aria-label="Main navigation">{links}</nav></aside>
    <div className="workspace-main">
      <header className="workspace-header"><button type="button" className="workspace-menu" aria-label="Navigation" aria-expanded={menu} aria-controls="mobile-navigation" onClick={()=>setMenu(v=>!v)}><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 6h18M3 12h18M3 18h18"/></svg></button><strong className="workspace-header-title"><span>{path.startsWith('/administration/locations')?'Branches & warehouses':path==='/working-location'?'Working location':path==='/employee-portal'?'Employee portal':(path==='/attendance'||path.startsWith('/attendance/'))?'Attendance':(path==='/employees'||path.startsWith('/employees/'))?'Employees':'Administration'}</span><span className="brand-short">BEAHA ERP</span></strong>{me.deliveredActions.includes('locations.context')&&<button className="text-button working-location-label" onClick={()=>go('/working-location')}>{workingLocation??'Choose location'}</button>}<button className="text-button" onClick={()=>go('/profile')}>Profile</button></header>
      {menu&&<nav id="mobile-navigation" className="workspace-mobile-nav" aria-label="Mobile navigation">{links}<button onClick={()=>go('/profile')}>Profile</button></nav>}
      {home?<><main className="workspace-content"><h1>Workspace</h1><p className="workspace-subtitle">Welcome, {me.user.name}</p>
        <section className="workspace-card" aria-label="Available features">
          {nav.length?nav.map(n=><div className="workspace-feature" key={n.path}><div><strong>{n.label}</strong><p>{n.path==='/administration/users'?'Manage authorized accounts':n.path==='/administration/roles'?'Manage delivered permissions':'Open authorized feature'}</p></div><button className="text-button" onClick={()=>go(n.path)}>Open <span className="sr-only">{n.label}</span></button></div>):<p className="workspace-empty">{me.user.roleName==='Master Admin'?'No administrative features available yet.':'No operational access is available yet. If you need additional access, contact your administrator.'}</p>}
        </section>{nav.length>0&&<p className="workspace-note">Only available features are displayed.</p>}
      </main><footer className="workspace-footer"><button className="primary-button" onClick={()=>go('/profile')}>Profile</button></footer></>:profile?<><main className="workspace-content"><h1>My profile</h1><p className="workspace-subtitle">Your own account details</p>
        <section className="workspace-card profile-card" aria-label="Own profile">
          <dl><dt>Name</dt><dd>{me.user.name}</dd><dt>Mobile number</dt><dd>{me.user.mobileDisplay}</dd><dt>Role</dt><dd>{me.user.roleName}</dd></dl>
          <div className="profile-label" id="appearance-label">Appearance</div><div className="appearance-options" role="group" aria-labelledby="appearance-label">{(['light','dark','system'] as const).map(a=><button type="button" key={a} aria-pressed={appearance===a} onClick={()=>onAppearance(a)}>{a[0].toUpperCase()+a.slice(1)}</button>)}</div>
        </section><p className="workspace-note">{appearance==='system'?'System uses your device appearance.':'Appearance only is saved on this device.'}</p>
      </main><footer className="workspace-footer"><button className="primary-button" onClick={onSignOut}>Sign out</button></footer></>:allowed&&children?children:<main className="workspace-content"><h1>Page unavailable</h1><div className="workspace-card"><p role="alert">You do not have access to this page. Contact your administrator if you need access.</p><button className="text-button" onClick={()=>go('/home')}>Return to workspace</button></div></main>}
    </div>
  </div>;
}
