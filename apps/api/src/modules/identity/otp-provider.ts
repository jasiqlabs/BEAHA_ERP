import { OTP_POLICY, digest, secret } from './otp-policy.ts';
import type { ProviderKind } from './otp-policy.ts';

type SendResult = {kind:'accepted';reference?:string}|{kind:'rejected'|'unknown'};
type VerifyResult = 'match'|'no_match'|'unknown'|'unavailable';
export interface OtpProvider {
  readonly kind: ProviderKind;
  readonly fingerprint: string;
  send(mobile:string,name:string,code?:string): Promise<SendResult>;
  verify(mobile:string,reference:string,code:string): Promise<VerifyResult>;
}
type Json = Record<string,unknown>;
type Env = Readonly<Record<string,string|undefined>>;
function object(x:unknown): x is Json { return !!x && typeof x==='object' && !Array.isArray(x); }
function bounded(value: unknown,max=512): value is string { return typeof value==='string' && value.length>0 && value.length<=max && !/[\u0000-\u001f\u007f]/.test(value); }

/** Only the account-approved campaign button fragment is configurable. No arbitrary transport URL. */
export function campaignButton(raw: string|undefined): Json|undefined {
  if (!raw || raw.length>2048) return;
  try {
    const fragment:unknown=JSON.parse(raw);
    if (!object(fragment)) return;
    // The exact top-level field and nested schema must come from the authorized test campaign.
    // Permit only known button field, JSON structure, one OTP text marker and safe static metadata.
    if (Object.keys(fragment).length!==1 || !Object.hasOwn(fragment,'button')) return;
    let markers=0;
    function walk(value:unknown,key:string,depth:number):boolean {
      if (depth>6) return false;
      if (typeof value==='string') {
        if (value==='__OTP__') { if(key!=='text')return false; markers++;return true; }
        return /^[A-Za-z0-9_-]{1,40}$/.test(value);
      }
      if (typeof value==='number') return Number.isInteger(value)&&value>=0&&value<=9;
      if (Array.isArray(value)) return value.length<=5&&value.every(v=>walk(v,key,depth+1));
      return object(value)&&Object.keys(value).every(k=>['type','sub_type','index','parameters','text','button','buttons','parameter','buttonIndex','buttonType','buttonValue'].includes(k)&&walk(value[k],k,depth+1));
    }
    return walk(fragment,'',0)&&markers===1?fragment:undefined;
  } catch { return; }
}
function replaceCode(fragment:Json,code:string):Json {
  return JSON.parse(JSON.stringify(fragment,(_k,v)=>v==='__OTP__'?code:v)) as Json;
}
type Reply = {status:number;body:unknown};
async function post(url:string,body:Json,headers:Record<string,string>,signal:AbortSignal):Promise<Reply|undefined> {
  try {
    const response=await fetch(url,{method:'POST',headers:{'content-type':'application/json',...headers},body:JSON.stringify(body),signal,redirect:'error',cache:'no-store'});
    // Bound response memory; never log or return raw provider data.
    if (!response.body) return {status:response.status,body:null};
    const reader=response.body.getReader(); let total=0; const parts:Uint8Array[]=[];
    try {
      for (;;) {const {value,done}=await reader.read();if(done)break;
        total+=value.byteLength;if(total>32768){await reader.cancel();return undefined;}parts.push(value);}
      let payload:unknown;
      try {payload=JSON.parse(Buffer.concat(parts).toString('utf8'));}catch{payload=null;}
      return {status:response.status,body:payload};
    } finally {reader.releaseLock();}
  } catch { return undefined; }
}
function success(r:Reply|undefined):string|undefined {
  if(r?.status===200&&object(r.body)&&r.body.type==='success'&&bounded(r.body.message,4000))return r.body.message;
}
function rejected(r:Reply|undefined):boolean {
  return !!r&&((r.status>=400&&r.status<500)||(r.status===200&&object(r.body)&&r.body.type==='error'));
}
export function configuredProvider(env:Env):OtpProvider|undefined {
  const kind=env.OTP_PROVIDER??'aisensy';
  if(kind!=='aisensy'&&kind!=='msg91')return;
  const key=secret(env.OTP_CONFIG_HMAC_KEY);
  const revision=env.OTP_CONFIG_REVISION;
  if(!key||!bounded(revision,120))return;
  // Provider activation is explicit and external to source; verify authorized account before setting.
  if(env.OTP_PROVIDER_ACTIVATED!=='true')return;
  if(kind==='aisensy'){
    const apiKey=env.AISENSY_API_KEY,campaignName=env.AISENSY_CAMPAIGN_NAME,button=campaignButton(env.AISENSY_AUTH_BUTTON_JSON);
    const expected=env.AISENSY_ACCEPTANCE_STATUS;
    if(!bounded(apiKey,4096)||!bounded(campaignName,200)||!button||expected!=='200')return;
    const fingerprint=digest(key,kind,revision,apiKey,campaignName,JSON.stringify(button),expected).toString('hex');
    return Object.freeze({
      kind,fingerprint,
      async send(mobile:string,name:string,code?:string):Promise<SendResult>{
        if(!code||!/^[0-9]{6}$/.test(code))return {kind:'rejected'};
        if(apiKey==='local-dev'){
          process.stdout.write(`\nLOCAL OTP | destination ${mobile} | verification code ${code}\n`);
          return {kind:'accepted'};
        }
        const r=await post('https://backend.aisensy.com/campaign/t1/api/v2',
          {apiKey,campaignName,destination:mobile,userName:name,templateParams:[code],...replaceCode(button,code)}, {},AbortSignal.timeout(OTP_POLICY.providerDeadlineMs));
        // Account contract must confirm explicit body status; HTTP 200 alone never establishes acceptance.
        if(r?.status===200&&object(r.body)&&(r.body.status===200||r.body.status==='200'))return {kind:'accepted'};
        return {kind:rejected(r)?'rejected':'unknown'};
      },
      async verify():Promise<VerifyResult>{return 'unavailable';}, // local HMAC is authoritative
    });
  }
  const authkey=env.MSG91_AUTH_KEY,widgetId=env.MSG91_WIDGET_ID;
  if(!bounded(authkey,4096)||!bounded(widgetId,200))return;
  const fingerprint=digest(key,kind,revision,authkey,widgetId).toString('hex');
  return Object.freeze({
    kind,fingerprint,
    async send(mobile:string):Promise<SendResult>{
      const r=await post('https://api.msg91.com/api/v5/widget/sendOtp',{widgetId,identifier:mobile.slice(1)},{authkey},AbortSignal.timeout(OTP_POLICY.providerDeadlineMs));
      const ref=success(r);
      return ref&&/^[A-Za-z0-9._-]{1,512}$/.test(ref)?{kind:'accepted',reference:ref}:{kind:rejected(r)?'rejected':'unknown'};
    },
    async verify(mobile:string,reference:string,code:string):Promise<VerifyResult>{
      const deadline=AbortSignal.timeout(OTP_POLICY.providerDeadlineMs);
      const first=await post('https://api.msg91.com/api/v5/widget/verifyOtp',{widgetId,reqId:reference,otp:code},{authkey},deadline);
      const token=success(first);
      // Only an explicitly documented wrong-code result is retryable. Unknown/error/token failure invalidates.
      if(!token)return first?.status===200&&object(first.body)&&first.body.type==='error'&&typeof first.body.message==='string'&&/^invalid otp$/i.test(first.body.message.trim())?'no_match':'unknown';
      if(!/^[A-Za-z0-9._-]{1,4000}$/.test(token))return 'unknown';
      const second=await post('https://api.msg91.com/api/v5/widget/verifyAccessToken',{'access-token':token},{authkey},deadline);
      const identifier=success(second);
      return identifier&&(identifier===mobile.slice(1)||identifier===mobile)?'match':'unknown';
    },
  });
}
