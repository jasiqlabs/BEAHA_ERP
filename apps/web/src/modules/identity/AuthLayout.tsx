import type {ReactNode} from 'react';
import './auth.css';

/** Shared shell for login, OTP, session recovery and sign-out reconciliation. */
export function AuthLayout({children}:{children:ReactNode}){
 return <main className="auth-shell">
  <aside className="auth-brand-panel">
   <div className="auth-brand"><span className="auth-brand-mark" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none"><rect x="3" y="3" width="7" height="7" rx="1.5" fill="currentColor"/><rect x="14" y="3" width="7" height="7" rx="1.5" fill="currentColor"/><rect x="3" y="14" width="7" height="7" rx="1.5" fill="currentColor"/><rect x="14" y="14" width="7" height="7" rx="1.5" fill="currentColor"/></svg></span>BEAHA ERP</div>
   <div className="auth-brand-story"><span className="auth-eyebrow">RETAIL MANAGEMENT</span><p className="auth-brand-headline">Simplify operations.<br/><span>Empower business.</span></p><p className="auth-brand-description">One connected workspace for your retail operations.</p></div>
   <p className="auth-brand-footer">Enterprise Resource Planning</p>
  </aside>
  <div className="auth-main"><div className="auth-layout">
   <div className="auth-emblem" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/><path d="M12 14v3"/></svg></div>
   {children}
  </div><footer className="auth-footer">BEAHA ERP · Enterprise Resource Planning</footer></div>
 </main>;
}
