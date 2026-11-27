import type {ReactNode} from 'react';
import './auth.css';

/** Shared shell for login, OTP, session recovery and sign-out reconciliation. */
export function AuthLayout({children}:{children:ReactNode}){
 return <main className="auth-shell">
  <div className="auth-parent-card">
  <aside className="auth-brand-panel">
   <div className="auth-brand"><span className="auth-brand-mark" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none"><rect x="3" y="3" width="7" height="7" rx="1.5" fill="currentColor"/><rect x="14" y="3" width="7" height="7" rx="1.5" fill="currentColor"/><rect x="3" y="14" width="7" height="7" rx="1.5" fill="currentColor"/><rect x="14" y="14" width="7" height="7" rx="1.5" fill="currentColor"/></svg></span>BEAHA ERP</div>
   <div className="auth-brand-story"><span className="auth-eyebrow">RETAIL MANAGEMENT</span><p className="auth-brand-headline">Simplify operations.<br/><span>Empower business.</span></p><p className="auth-brand-description">One connected workspace for your retail operations.</p></div>
   <div className="auth-capabilities" aria-label="ERP capabilities">
    <div><span className="auth-feature-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M3 8h18l-2-5H5L3 8Zm0 0v2a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0V8M5 13v8h14v-8M10 21v-6h4v6"/></svg></span><span>Inventory<br/>Management</span></div>
    <div><span className="auth-feature-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><rect x="4" y="12" width="3" height="8" rx="1"/><rect x="10.5" y="4" width="3" height="16" rx="1"/><rect x="17" y="8" width="3" height="12" rx="1"/></svg></span><span>Sales &amp;<br/>Reports</span></div>
    <div><span className="auth-feature-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><circle cx="9" cy="7" r="3"/><path d="M3 20v-3a5 5 0 0 1 5-5h2a5 5 0 0 1 5 5v3H3Zm13-16a3 3 0 0 1 0 6m2 3a5 5 0 0 1 3 4v3"/></svg></span><span>Team &amp;<br/>Access</span></div>
   </div>
   <svg className="auth-wave" aria-hidden="true" viewBox="0 0 600 140" preserveAspectRatio="none"><defs><linearGradient id="auth-wave-gradient" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stopColor="#2854e7"/><stop offset=".65" stopColor="#377cf7"/><stop offset="1" stopColor="#5fd5ff"/></linearGradient></defs><path d="M0 140V114C132 29 205 134 338 80S505 20 600 0V140Z" fill="url(#auth-wave-gradient)" opacity=".75"/><path d="M0 140C163 87 206 154 376 94S525 24 600 18V140Z" fill="#132e76" opacity=".75"/></svg>
  </aside>
  <div className="auth-main"><div className="auth-layout">
   <div className="auth-emblem" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/><path d="M12 14v3"/></svg></div>
   {children}
  </div></div>
  </div>
  <footer className="auth-footer">BEAHA ERP · Enterprise Resource Planning</footer>
 </main>;
}
