import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import type { AuthMe, OtpFlow } from '@beaha/contracts';
import { RequestFault } from '../../shared/api.ts';
import { authApi } from './auth-api.ts';
import type { AuthApi } from './auth-api.ts';
import {AuthLayout} from './AuthLayout.tsx';
import {LoadingLabel} from '../../shared/Loading.tsx';
import {uncertainOtpRequest,otpTimeLabel} from './form-review.ts';

type Phase='mobile'|'code'|'check'|'requestUnknown'|'unavailable'|'rateLimit';
type Notice={message:string;field?:string;retry?:number};
type Deadline={resendAt:number;expiresAt:number};
function localMobile(value:string):string{
  const cleaned=value.replace(/[ ()-]/g,'');
  return cleaned.startsWith('+91')?cleaned.slice(3):cleaned;
}
function notice(e:unknown):Notice {
  if(e instanceof RequestFault){
    // Only the API's approved safe business envelope is used, never raw transport error text.
    return {message:e.details.message+(e.details.supportRef?' Support reference: '+e.details.supportRef:''),field:e.details.field,retry:e.details.retryAfterSeconds};
  }
  return {message:'The request could not be confirmed. Check your connection and try again.'};
}


export function AuthScreen({onAuthenticated,api=authApi,initialMessage}:{onAuthenticated:(me:AuthMe)=>void;api?:AuthApi;initialMessage?:string}){
  const [phase,setPhase]=useState<Phase>('mobile'),[mobile,setMobile]=useState(''),[code,setCode]=useState('');
  const [flow,setFlow]=useState<OtpFlow|null>(null),[deadline,setDeadline]=useState<Deadline|null>(null);
  const [now,setNow]=useState(Date.now),[waitUntil,setWaitUntil]=useState(0),[verifyWaitUntil,setVerifyWaitUntil]=useState(0),[pendingAction,setPendingAction]=useState<'send'|'resend'|'verify'|'check'|null>(null);
  const pending=pendingAction!==null;
  const [error,setError]=useState<Notice|null>(initialMessage?{message:initialMessage}:null);
  const busy=useRef(false),heading=useRef<HTMLHeadingElement>(null),input=useRef<HTMLInputElement>(null);
  const resendLeft=deadline?Math.max(0,Math.ceil((deadline.resendAt-now)/1000)):0;
  const expiresLeft=deadline?Math.max(0,Math.ceil((deadline.expiresAt-now)/1000)):0;
  const waitLeft=Math.max(0,Math.ceil((waitUntil-now)/1000));
  const verifyWaitLeft=Math.max(0,Math.ceil((verifyWaitUntil-now)/1000));
  useEffect(()=>{
    if(!deadline&&!waitUntil&&!verifyWaitUntil)return;
    const timer=window.setInterval(()=>setNow(Date.now()),1000);
    return ()=>window.clearInterval(timer);
  },[deadline,waitUntil,verifyWaitUntil]);
  useEffect(()=>{heading.current?.focus();},[phase]);
  function setFailure(e:unknown,kind:'send'|'verify'='send'){const n=notice(e);setError(n);if(n.retry){const until=Date.now()+n.retry*1000;if(kind==='verify')setVerifyWaitUntil(old=>Math.max(old,until));else setWaitUntil(old=>Math.max(old,until));setNow(Date.now());}}
  function sendFailure(e:unknown,initial:boolean){
    setFailure(e);
    if(uncertainOtpRequest(e instanceof RequestFault?e.status:undefined)){
      // Even a known unavailable envelope may follow an unconfirmed send; retain the safety wait.
      setPhase(e instanceof RequestFault&&e.status===503&&e.details.code==='SIGN_IN_UNAVAILABLE'?'unavailable':'requestUnknown');
      setWaitUntil(old=>Math.max(old,Date.now()+60000));setNow(Date.now());
    }else if(initial&&e instanceof RequestFault&&e.status===429&&e.details.code==='WAIT')setPhase('rateLimit');
  }
  function acceptFlow(next:OtpFlow){
    const t=Date.now();setFlow(next);setDeadline({resendAt:t+next.resendAfterSeconds*1000,expiresAt:t+next.expiresInSeconds*1000});
    setNow(t);setCode(next.devCode??'');setError(null);setPhase('code');
    history.replaceState(null,'','/verify');
  }
  async function run(action:NonNullable<typeof pendingAction>,task:()=>Promise<void>){
    if(busy.current)return;busy.current=true;setPendingAction(action);setError(null);
    try{await task();}finally{busy.current=false;setPendingAction(null);}
  }
  function changeNumber(){setPhase('mobile');setFlow(null);setDeadline(null);setCode('');setError(null);history.replaceState(null,'','/login');}
  async function request(e:FormEvent){
    e.preventDefault();if(waitLeft||busy.current)return;
    const m=localMobile(mobile);
    if(!/^[6-9][0-9]{9}$/.test(m)){setError({message:'Enter a valid 10-digit Indian mobile number.',field:'mobile'});input.current?.focus();return;}
    setMobile(m);
    await run('send',async()=>{
      try{acceptFlow(await api.request('+91'+m));}
      catch(e){sendFailure(e,true);}
    });
  }
  async function resend(){
    if(!flow||resendLeft||waitLeft||busy.current)return;
    await run('resend',async()=>{
      try{acceptFlow(await api.resend(flow.flowRef));}
      catch(e){sendFailure(e,false);}
    });
  }
  async function verify(e:FormEvent){
    e.preventDefault();if(!flow||!expiresLeft||verifyWaitLeft||busy.current)return;
    if(!/^[0-9]{6}$/.test(code)){setError({message:'Enter the six-digit verification code.',field:'code'});input.current?.focus();return;}
    await run('verify',async()=>{
      try{
        await api.verify(flow.flowRef,code);
        setCode('');
        // The cookie must be usable. Never render private UI solely on a POST response.
        try{onAuthenticated(await api.me());}catch(e){setFailure(e,'verify');setPhase('check');}
      }catch(e){
        setCode('');setFailure(e,'verify');
        if(!(e instanceof RequestFault)||e.status===0||e.status===409||e.status>=500)setPhase('check');
      }
    });
  }
  async function check(){
    await run('check',async()=>{
      try{onAuthenticated(await api.me());}
      catch(e){setFailure(e,'verify');if(e instanceof RequestFault&&e.status===401){const next=deadline?.resendAt??Date.now();changeNumber();setError({message:'Sign-in was not confirmed. Request a fresh code when available.'});setWaitUntil(old=>Math.max(old,next));setNow(Date.now());}}
    });
  }
  const title=phase==='mobile'?'Sign in':phase==='code'||phase==='check'?'Verify code':phase==='unavailable'?'Sign in unavailable':phase==='rateLimit'?'Request limit reached':'Code request not confirmed';
  const subtitle=phase==='mobile'?'Use your registered mobile number.':phase==='code'?flow?.message:phase==='check'?'Do not submit another verification while this is pending.':phase==='unavailable'?'Your sign-in could not be completed.':phase==='rateLimit'?'Your account details remain private.':'Do not assume the message was delivered.';
  return <AuthLayout>{phase==='mobile'&&<p className="auth-welcome">Welcome back</p>}
    <h1 tabIndex={-1} ref={heading}>{title}</h1><p className="auth-subtitle">{subtitle}</p>
    {phase==='mobile'&&<form onSubmit={request} noValidate>
      <div className="auth-card"><label htmlFor="mobile">Mobile number</label>
        <div className={'auth-input-group'+(error?.field==='mobile'?' invalid':'')}><span className="auth-country" aria-hidden="true">+91</span><input ref={input} id="mobile" aria-label="Indian mobile number" aria-invalid={error?.field==='mobile'} aria-describedby={error?'auth-message':'mobile-hint'} type="tel" autoComplete="tel-national" inputMode="tel" maxLength={40} placeholder="Enter 10-digit mobile number" value={mobile} onChange={e=>setMobile(localMobile(e.target.value))} disabled={pending}/></div>
      </div>
      <div className="auth-feedback"><p id="mobile-hint">Contact your administrator for access.</p>{pending&&<p role="status">Please wait. Do not submit again.</p>}{error&&<p role="alert" id="auth-message">{error.message}</p>}{waitLeft>0&&<p>Try again in {otpTimeLabel(waitLeft)}.</p>}</div>
      <button className="primary-button" disabled={pending||waitLeft>0} type="submit"><LoadingLabel active={pendingAction==='send'}>{pending?'Sending…':'Send verification code'}</LoadingLabel></button>
    </form>}
    {phase==='code'&&<form className="auth-verify" onSubmit={verify} noValidate>
      <div className="auth-card"><span className="field-label">Registered mobile</span><div className="readonly-value">+91 ••••••{mobile.slice(-4)}</div>
        <label htmlFor="code">Verification code</label>
        {flow?.devCode&&<div style={{margin:'6px 0 10px 0',padding:'8px 12px',background:'#e0e7ff',border:'1px solid #c7d2fe',borderRadius:'6px',display:'flex',alignItems:'center',justifyContent:'space-between',color:'#3730a3',fontSize:'13px'}}>
          <span>Test OTP: <strong style={{letterSpacing:'1px'}}>{flow.devCode}</strong></span>
          <button type="button" onClick={()=>setCode(flow.devCode!)} style={{background:'none',border:'none',color:'#4338ca',fontWeight:600,cursor:'pointer',textDecoration:'underline'}}>Auto-fill</button>
        </div>}
        <div className={'auth-input-group'+(error?.field==='code'?' invalid':'')}><input ref={input} id="code" aria-invalid={error?.field==='code'} aria-describedby="code-guidance" autoComplete="one-time-code" inputMode="numeric" type="text" maxLength={6} placeholder="Enter 6-digit code" value={code} onChange={e=>setCode(e.target.value)} disabled={pending}/></div>
      </div>
      <div className="auth-feedback" id="code-guidance">{error&&<p role="alert">{error.message}</p>}{pending&&<p role="status">Please wait. Do not submit again.</p>}{!expiresLeft?<p>This code has expired. Request a fresh code from sign in.</p>:<p>{waitLeft?'New code temporarily unavailable':resendLeft?'Resend in '+otpTimeLabel(resendLeft):'Resend available'} · Change number</p>}{waitLeft>0&&<p>Request another code in {otpTimeLabel(waitLeft)}.{!verifyWaitLeft&&expiresLeft>0?' You can still verify a valid code.':''}</p>}{verifyWaitLeft>0&&<p>Try verification again in {otpTimeLabel(verifyWaitLeft)}.</p>}</div>
      <div className="auth-secondary"><button type="button" className="text-button" disabled={pending||resendLeft>0||waitLeft>0||!expiresLeft} onClick={resend}><LoadingLabel active={pendingAction==='resend'}>{pendingAction==='resend'?'Resending…':resendLeft?'Resend unavailable':'Resend code'}</LoadingLabel></button><button type="button" className="text-button" disabled={pending} onClick={changeNumber}>Change number</button></div>
      <button className="primary-button" type="submit" disabled={pending||verifyWaitLeft>0||!expiresLeft}><LoadingLabel active={pendingAction==='verify'}>{pendingAction==='verify'?'Verifying…':'Verify'}</LoadingLabel></button>
    </form>}
    {phase==='check'&&<><div className="auth-card status-card"><p role="status">Verification is unconfirmed. Wait before checking your session.</p>{error&&<p role="alert">{error.message}</p>}</div><button className="primary-button" disabled={pending} onClick={check}><LoadingLabel active={pendingAction==='check'}>{pending?'Checking…':'Check sign-in'}</LoadingLabel></button></>}
    {phase==='unavailable'&&<><div className="auth-card status-card">{error&&<p role="alert">{error.message}</p>}<p>Do not assume the message was delivered.</p>{waitLeft>0&&<p>Try again in {otpTimeLabel(waitLeft)}.</p>}</div><button className="primary-button" disabled={pending} onClick={changeNumber}>Try again</button></>}
    {phase==='rateLimit'&&<><div className="auth-card status-card">{error&&<p role="alert">{error.message}</p>}{waitLeft>0&&<p>Try again in {otpTimeLabel(waitLeft)}.</p>}</div><button className="primary-button" disabled={pending} onClick={changeNumber}>Return to sign in</button></>}
    {phase==='requestUnknown'&&<><div className="auth-card status-card"><p role="status">Wait before requesting a new code. Never submit an old code.</p>{error&&<p role="alert">{error.message}</p>}</div><button className="primary-button" disabled={pending} onClick={changeNumber}>Return to sign in</button></>}
  </AuthLayout>;
}
