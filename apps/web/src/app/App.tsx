import { useEffect, useState } from 'react';
import type { AuthMe } from '@beaha/contracts';
import { AuthScreen } from '../modules/identity/AuthScreen.tsx';
import { authApi } from '../modules/identity/auth-api.ts';
import { RequestFault } from '../shared/api.ts';

export function App(){
  const [me,setMe]=useState<AuthMe|null>(null),[checking,setChecking]=useState(true),[message,setMessage]=useState('');
  const [retry,setRetry]=useState(0);
  useEffect(()=>{
    let active=true;
    setChecking(true);
    authApi.me().then(result=>{if(active){setMe(result);history.replaceState(null,'','/home');}})
      .catch(e=>{if(active){setMe(null);history.replaceState(null,'','/login');if(!(e instanceof RequestFault&&e.status===401))setMessage('Sign-in status could not be confirmed. Check your connection or try again.');}})
      .finally(()=>{if(active)setChecking(false);});
    return ()=>{active=false;};
  },[retry]);
  if(checking)return <main className="auth-layout"><div className="auth-brand">BEAHA ERP</div><h1>Checking sign-in</h1><p role="status">Please wait.</p></main>;
  if(!me)return <AuthScreen initialMessage={message} onAuthenticated={result=>{setMe(result);setMessage('');history.replaceState(null,'','/home');}}/>;
  return <main className="auth-layout"><div className="auth-brand">BEAHA ERP</div><h1>Workspace</h1><p className="auth-subtitle">Welcome, {me.user.name}</p><div className="auth-card status-card"><p>No operational access is available yet.</p><p>Only delivered and authorized features are displayed.</p></div><button className="primary-button" onClick={()=>setRetry(x=>x+1)}>Refresh access</button></main>;
}
