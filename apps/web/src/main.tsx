import { StrictMode,Component } from 'react';
import type {ReactNode} from 'react';
import {AuthLayout} from './modules/identity/AuthLayout.tsx';
import { createRoot } from 'react-dom/client';
import { App } from './app/App.tsx';
import './shared/theme.css';
const target = document.getElementById('root');
if (!target) throw new Error('Application mount unavailable.');
/** A failed screen never displays a stack, internal identifier or blank private
 * workspace. Reload is explicit: an unconfirmed write must be checked first. */
class ScreenBoundary extends Component<{children:ReactNode},{failed:boolean}> {
 state={failed:false};
 static getDerivedStateFromError(){return {failed:true};}
 render(){
  if(!this.state.failed)return this.props.children;
  return <AuthLayout><h1>This screen could not be displayed</h1><div className="auth-card status-card" role="alert"><p>Reopen the application. If you were saving a change, check the original record or its history before submitting again.</p><p>If the problem continues, contact your administrator.</p></div><button type="button" className="primary-button" onClick={()=>window.location.reload()}>Reopen application</button></AuthLayout>;
 }
}
const screenFailure=()=>console.warn('BEAHA: screen display unavailable.');
createRoot(target,{onCaughtError:screenFailure,onUncaughtError:screenFailure,onRecoverableError:screenFailure}).render(<StrictMode><ScreenBoundary><App/></ScreenBoundary></StrictMode>);
