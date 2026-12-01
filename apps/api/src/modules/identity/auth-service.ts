import { randomUUID } from 'node:crypto';
import type { Knex } from 'knex';
import { ApiFault } from '../../platform/http-fault.ts';
import {operationDiagnostic,bindObservedActor,recordTransactionRetry,isPassiveReadRequest} from '../../platform/request-observability.ts';
import { configuredProvider } from './otp-provider.ts';
import { createOtpAvailability } from './otp-availability.ts';
import { sessionValid, shouldTouchSession } from './session-policy.ts';
import {PolicyStreams} from './policy-streams.ts';
import type {PolicyStreamResponse} from './policy-streams.ts';
import {beginWorkspaceChanges,finishWorkspaceChanges} from '../../platform/workspace-changes.ts';
import type {WorkspaceChange,WorkspaceStreamScope} from '../../platform/workspace-changes.ts';
import { cleanupExpiredSecurityRecords } from './auth-retention.ts';
import type { OtpProvider } from './otp-provider.ts';
import { OTP_POLICY as P, neutralMessage, unavailable, invalidCode, waitFault, normalizeMobile, requireCode, requireFlow, secret, digest, subjectKey, verifier, equal, newOtp, newSession, sessionDigest, csrfToken, csrfMatches, sealReference, openReference, windowCounter, neutralRelease, sourceAddress } from './otp-policy.ts';

type Tx = Knex.Transaction;
type PortalCheck=(tx:Tx,userId:string)=>Promise<boolean>;
type StreamScopeResolver=(tx:Tx,actor:AuthorizedIdentity)=>Promise<WorkspaceStreamScope>;
type Env = Readonly<Record<string,string|undefined>>;
type User = {id:string;display_name:string;mobile_e164:string;role_id:string;active:boolean;security_version:string;version:string};
type Role = {id:string;name:string;active:boolean;protected:boolean;auth_epoch:string;template_key?:string|null};
type Actor = {user:User;role:Role};
export type AuthorizedIdentity = Readonly<Actor & { actions:readonly string[]; policyVersion:string }>;
type Guard = {id:number;policy_version:string;bootstrapped_at:Date|null};
type Subject = {subject_key:Buffer;current_challenge_id:string|null;subject_window_start:Date;send_count:number;day_window_start:Date;day_send_count:number;verify_window_start:Date;verify_count:number;last_requested_at:Date|null};
type Challenge = {id:string;subject_key:Buffer;user_id:string|null;user_security_version:string|null;provider:'aisensy'|'msg91';config_fingerprint:string;state:string;verifier_digest:Buffer|null;provider_ref_ciphertext:Buffer|null;expires_at:Date;resend_after:Date;attempt_count:number;send_claim_token:string|null;verify_claim_token:string|null;verify_claim_until:Date|null};
type Session = {token_digest:Buffer;user_id:string;user_security_version:string;role_id:string;role_auth_epoch:string;issued_at:Date;expires_at:Date;last_seen_at:Date;revoked_at:Date|null};
type Keys = {subject:Buffer;verifier:Buffer;reference:Buffer;rate:Buffer;csrf:Buffer};
type Flow = {flowRef:string;expiresInSeconds:number;resendAfterSeconds:number;message:string;devCode?:string};
type Self = {id:string;name:string;mobileDisplay:string;roleName:string;canUseOperations:boolean};
type Login = {token:string;user:Self;csrfToken:string};
type Decision<T> = {value:T}|{fault:ApiFault};
type Issue = {id:string;claim:string;key:Buffer;actor:Actor|undefined;code:string|undefined;expires:Date;resend:Date};
type RemoteVerify = {claim:string;challenge:Challenge;actor:Actor;reference:string};

function fault<T>(e:ApiFault):Decision<T>{return {fault:e};}
function value<T>(v:T):Decision<T>{return {value:v};}
function unwrap<T>(r:Decision<T>):T {if('fault' in r)throw r.fault;return r.value;}
function keys(env:Env):Keys|undefined{
  const parts=[secret(env.OTP_SUBJECT_HMAC_KEY),secret(env.OTP_VERIFIER_HMAC_KEY),secret(env.OTP_REFERENCE_ENCRYPTION_KEY),secret(env.OTP_RATE_HMAC_KEY),secret(env.AUTH_CSRF_HMAC_KEY),secret(env.OTP_CONFIG_HMAC_KEY)];
  if(parts.some(x=>!x)||new Set(parts.map(x=>x?.toString('hex'))).size!==parts.length)return;
  const [subject,verifierKey,reference,rate,csrf]=parts as Buffer[];
  return {subject,verifier:verifierKey,reference,rate,csrf};
}
const plus=(d:Date,seconds:number)=>new Date(d.getTime()+seconds*1000);
const seconds=(end:Date,now:Date)=>Math.max(0,Math.ceil((end.getTime()-now.getTime())/1000));
const invalidated={state:'invalidated',verifier_digest:null,provider_ref_ciphertext:null,send_claim_token:null,verify_claim_token:null,verify_claim_until:null};
function pending(){return new ApiFault(409,{code:'VERIFY_PENDING',message:'Verification is still being checked. Check sign-in before trying again.'});}
function notSignedIn(){return new ApiFault(401,{code:'SIGN_IN_REQUIRED',message:'Sign in to continue.'});}
function safeSelf(a:Actor,actions:string[]=[]):Self{return {id:a.user.id,name:a.user.display_name,mobileDisplay:a.user.mobile_e164,roleName:a.role.name,canUseOperations:false};}
function validToken(token:unknown):token is string{return typeof token==='string'&&/^[A-Za-z0-9_-]{43}$/.test(token);}
async function dbNow(tx:Tx):Promise<Date>{const r=await tx.raw('SELECT clock_timestamp() AS current_time');const n=r.rows[0]?.current_time;if(!(n instanceof Date))throw unavailable();return n;}
/** Presentation preference only. The list has already been constructed from current delivered grants. */
function prioritizeLanding<T extends {path:string}>(navigation:T[],templateKey?:string|null):T[]{
 const preferences:Record<string,readonly string[]>={
  master_admin:['/reports'],admin_general_manager:['/reports'],branch_manager:['/reports'],
  cashier:['/pos','/sales','/estimates'],sales_executive:['/catalog','/leads','/estimates'],
  warehouse_operator:['/inventory','/stock-transfers'],purchase_operator:['/purchases'],
  accountant:['/reports','/journals','/journals/accounts'],customer_service:['/complaints'],
  delivery_executive:['/delivery'],hr_attendance_admin:['/employees','/attendance'],employee:['/attendance','/employee-portal','/attendance/me/payslips']
 };
 const fallback=['/reports','/pos','/inventory','/purchases','/catalog','/leads','/complaints','/delivery','/employees','/attendance','/journals','/sales','/estimates','/customers','/stock-transfers','/employee-portal','/attendance/me/payslips'];
 const candidates=[...(templateKey&&Object.hasOwn(preferences,templateKey)?preferences[templateKey]:[]),...fallback];
 const preferred=candidates.map(path=>navigation.find(x=>x.path===path)).find(x=>x!==undefined);
 return preferred?[preferred,...navigation.filter(x=>x!==preferred)]:navigation;
}
function reportNavigation(actions:readonly string[]){
 const candidates=["reports.sales.view","reports.customer_sales.view","reports.purchase.view","reports.supplier_purchase.view","reports.sales_return.view","reports.purchase_return.view","reports.product_inventory.view","reports.branch_stock.view","reports.warehouse_stock.view","reports.stock_transfer.view","reports.payment_mode.view","reports.finance_do.view","reports.wallet.view","reports.gst.view","reports.non_gst.view","reports.estimate.view","reports.delivery.view","reports.leads.view","reports.complaints.view","reports.attendance.view","reports.workforce.view",...(actions.includes("attendance.payroll.view")?["reports.issued_payroll.view"]:[])];
 const action=candidates.find(k=>actions.includes(k));
 return action?[{label:'Reports',path:'/reports',allowedActions:[action]}]:[];
}
async function txRetry<T>(db:Knex,fn:(tx:Tx)=>Promise<T>):Promise<T>{
  for(let retry=0;;retry++){
    try{return await db.transaction(fn);}
    catch(e:unknown){const code=e&&typeof e==='object'&&'code' in e?e.code:undefined;
      if(retry>=2||(code!=='40001'&&code!=='40P01'))throw e;
      recordTransactionRetry();
      await new Promise<void>(resolve=>setTimeout(resolve,10+Math.random()*30));}
  }
}
async function guard(tx:Tx,exclusive=false):Promise<Guard>{
  const q=tx<Guard>('identity_security_guard').where({id:1});
  const g=await (exclusive?q.forUpdate():q.forShare()).first();
  if(!g?.bootstrapped_at)throw unavailable();
  return g;
}
// Guard lock protects role/user association during hint lookup; lock role before user.
async function actorFor(tx:Tx,lookup:{id:string}|{mobile_e164:string}):Promise<Actor|undefined>{
  const hint=await tx<User>('identity_users').where(lookup).first();
  if(!hint)return;
  const role=await tx<Role>('identity_roles').where({id:hint.role_id}).forShare().first();
  const user=await tx<User>('identity_users').where({id:hint.id}).forShare().first();
  if(!role?.active||!user?.active||user.role_id!==role.id||('mobile_e164' in lookup&&user.mobile_e164!==lookup.mobile_e164))return;
  return {role,user};
}
async function loadSubject(tx:Tx,key:Buffer,now:Date):Promise<Subject>{
  await tx('identity_otp_subject').insert({subject_key:key,subject_window_start:now,day_window_start:now,verify_window_start:now}).onConflict('subject_key').ignore();
  const row=await tx<Subject>('identity_otp_subject').where({subject_key:key}).forUpdate().first();
  if(!row)throw unavailable();
  return row;
}
async function actionsFor(tx:Tx,a:Actor,portalCheck?:PortalCheck):Promise<string[]>{
  const q=tx('identity_actions as action').where({'action.delivered':true}).select('action.action_key');
  if(portalCheck&&!a.role.protected)q.where(function(){this.whereIn('action.scope_kind',['organization','location']).orWhereIn('action.action_key',['employees.portal.access','attendance.own.mark','attendance.own.history','attendance.own.payslips']);});else q.whereIn('action.scope_kind',['organization','location']);
  if(!a.role.protected)q.join('identity_role_actions as grant','grant.action_key','action.action_key').where('grant.role_id',a.role.id);
  const rows=await q.orderBy('action.action_key');
  const keys=rows.map((r:{action_key:string})=>r.action_key).filter(k=>a.role.protected||!['delivery.types.manage','finance.providers.manage'].includes(k));
  if(!keys.includes('employees.portal.access')||!portalCheck||!await portalCheck(tx,a.user.id))return keys.filter((k:string)=>k!=='employees.portal.access'&&k!=='attendance.own.mark'&&k!=='attendance.own.history'&&k!=='attendance.own.payslips');
  return keys;
}
async function createSession(tx:Tx,a:Actor,c:Challenge,now:Date,k:Keys,oldToken:unknown):Promise<Login>{
  const token=newSession();
  await tx('identity_otp_challenges').where({id:c.id}).update({...invalidated,state:'consumed',consumed_at:now});
  if(validToken(oldToken)) await tx('identity_sessions').where({token_digest:sessionDigest(oldToken)}).whereNull('revoked_at').update({revoked_at:now});
  await tx('identity_sessions').insert({token_digest:sessionDigest(token),user_id:a.user.id,user_security_version:a.user.security_version,role_id:a.role.id,role_auth_epoch:a.role.auth_epoch,issued_at:now,expires_at:plus(now,P.sessionSeconds),last_seen_at:now});
  return {token,user:safeSelf(a,await actionsFor(tx,a)),csrfToken:csrfToken(k.csrf,token)};
}
export class IdentityAuthService {
  private readonly policyStreams=new PolicyStreams();
  onModuleDestroy(){this.policyStreams.shutdown();}
  private readonly db:Knex;
  private readonly env:Env;
  private readonly keys:Keys|undefined;
  private readonly provider:OtpProvider|undefined;
  private readonly sendUnavailable:(()=>Promise<boolean>)|undefined;
  private readonly csrfKey:Buffer|undefined;
  private nextCleanupAt=0;
  readonly origin:string;
  private readonly portalCheck:PortalCheck|undefined;
  private readonly streamScope:StreamScopeResolver|undefined;
  constructor(db:Knex,env:Env,portalCheck?:PortalCheck,streamScope?:StreamScopeResolver){
    this.portalCheck=portalCheck;this.streamScope=streamScope;
    this.db=db;this.env=env;this.keys=keys(env);this.provider=configuredProvider(env);this.csrfKey=secret(env.AUTH_CSRF_HMAC_KEY);
    this.sendUnavailable=this.provider&&env.AISENSY_API_KEY!=='local-dev'?createOtpAvailability(this.provider.kind):undefined;
    const candidate=env.BEAHA_PUBLIC_ORIGIN??'';
    try {const u=new URL(candidate);const isLoopback=['localhost','127.0.0.1','[::1]'].includes(u.hostname);const validProtocol=u.protocol==='https:'||(isLoopback&&u.protocol==='http:');this.origin=validProtocol&&u.origin===candidate&&!u.username&&!u.password?candidate:'';}catch{this.origin='';}
  }
  private config(){if(!this.keys||!this.provider||!this.origin)throw unavailable();return {k:this.keys,p:this.provider};}
  private sessionKey(){if(!this.csrfKey||!this.origin)throw unavailable();return this.csrfKey;}
  private async maybeCleanup(){
    const now=performance.now();if(now<this.nextCleanupAt)return;this.nextCleanupAt=now+60000;
    try{await cleanupExpiredSecurityRecords(this.db);}catch(error){operationDiagnostic('error','IDENTITY_RETENTION_FAILED',error);}
  }
  private async admit(source:string,kind:'send'|'verify',k:Keys){
    const ip=sourceAddress(source);
    const decision=await txRetry(this.db,async tx=>{
      const now=await dbNow(tx);
      const limits=[
        {scope_kind:'global',scope_key:digest(k.rate,'global',kind),span:60,max:kind==='send'?P.globalSend1m:P.globalVerify1m},
        {scope_kind:'source',scope_key:digest(k.rate,'source',kind,ip),span:900,max:kind==='send'?P.sourceSend15m:P.sourceVerify15m},
      ];
      let wait=0;
      for(const l of limits){
        const window_start=new Date(Math.floor(now.getTime()/(l.span*1000))*l.span*1000);
        const where={scope_kind:l.scope_kind,scope_key:l.scope_key,window_start};
        await tx('identity_rate_windows').insert({...where,count:0}).onConflict(['scope_kind','scope_key','window_start']).ignore();
        const row=await tx('identity_rate_windows').where(where).forUpdate().first('count');
        if(!row)throw unavailable();
        if(Number(row.count)>=l.max)wait=Math.max(wait,seconds(plus(window_start,l.span),now));
        else await tx('identity_rate_windows').where(where).increment('count',1);
      }
      return wait;
    });
    if(decision)throw waitFault(decision);
    await this.maybeCleanup();
  }
  async request(mobileValue:unknown,source:string):Promise<Flow>{
    const mobile=normalizeMobile(mobileValue),{k,p}=this.config();
    await this.admit(source,'send',k);
    if(await this.sendUnavailable?.())throw unavailable();
    return this.issue({key:subjectKey(k.subject,mobile),mobile},k,p);
  }
  async resend(flowValue:unknown,source:string):Promise<Flow>{
    const flow=requireFlow(flowValue),{k,p}=this.config();
    await this.admit(source,'send',k);
    if(await this.sendUnavailable?.())throw unavailable();
    const hint=await this.db<Challenge>('identity_otp_challenges').where({id:flow}).first('subject_key','user_id');
    if(!hint)throw invalidCode();
    return this.issue({key:hint.subject_key,flow,userId:hint.user_id??undefined},k,p);
  }
  private async issue(input:{key:Buffer;mobile?:string;flow?:string;userId?:string},k:Keys,p:OtpProvider):Promise<Flow>{
    const started=performance.now();
    const issue=unwrap(await txRetry(this.db,async(tx):Promise<Decision<Issue>>=>{
      await guard(tx);
      let actor=input.mobile?await actorFor(tx,{mobile_e164:input.mobile}):input.userId?await actorFor(tx,{id:input.userId}):undefined;
      if(actor&&!equal(subjectKey(k.subject,actor.user.mobile_e164),input.key))actor=undefined;
      const s=await loadSubject(tx,input.key,await dbNow(tx));
      const old=s.current_challenge_id?await tx<Challenge>('identity_otp_challenges').where({id:s.current_challenge_id}).forUpdate().first():undefined;
      const now=await dbNow(tx);
      const fifteen=windowCounter(now,s.subject_window_start,s.send_count,900),day=windowCounter(now,s.day_window_start,s.day_send_count,86400);
      let wait=0;
      if(fifteen.count>=P.subjectSend15m)wait=Math.max(wait,seconds(plus(fifteen.start,900),now));
      if(day.count>=P.subjectSend24h)wait=Math.max(wait,seconds(plus(day.start,86400),now));
      await tx('identity_otp_subject').where({subject_key:input.key}).update({subject_window_start:fifteen.start,send_count:Math.min(P.subjectSend15m,fifteen.count+1),day_window_start:day.start,day_send_count:Math.min(P.subjectSend24h,day.count+1)});
      if(wait)return fault(waitFault(wait));
      if(input.flow){
        if(!old||old.id!==input.flow||old.state==='consumed'||old.expires_at<=now)return fault(invalidCode());
        if(old.config_fingerprint!==p.fingerprint||old.provider!==p.kind||(old.user_id!==null&&(!actor||actor.user.id!==old.user_id||String(actor.user.security_version)!==String(old.user_security_version)))){
          await tx('identity_otp_challenges').where({id:old.id}).update(invalidated);return fault(invalidCode());
        }
      }
      if(s.last_requested_at&&plus(s.last_requested_at,P.resendSeconds)>now)return fault(waitFault(seconds(plus(s.last_requested_at,P.resendSeconds),now)));
      if(old&&old.state!=='consumed')await tx('identity_otp_challenges').where({id:old.id}).update(invalidated);
      const id=randomUUID(),claim=randomUUID(),expires=plus(now,P.expiresSeconds),resend=plus(now,P.resendSeconds);
      const code=actor&&p.kind==='aisensy'?newOtp():undefined;
      await tx('identity_otp_challenges').insert({id,subject_key:input.key,user_id:actor?.user.id??null,user_security_version:actor?.user.security_version??null,purpose:'sign_in',provider:p.kind,config_fingerprint:p.fingerprint,state:'pending_send',verifier_digest:code?verifier(k.verifier,id,input.key,p.fingerprint,code):null,expires_at:expires,resend_after:resend,created_at:now,send_claim_token:claim});
      await tx('identity_otp_subject').where({subject_key:input.key}).update({current_challenge_id:id,last_requested_at:now});
      return value({id,claim,key:input.key,actor,code,expires,resend});
    }));
    // External work happens after commit, never under a lock. Shadow flows never call provider.
    const result=issue.actor?await p.send(issue.actor.user.mobile_e164,issue.actor.user.display_name,issue.code):{kind:'accepted' as const};
    if(issue.actor&&result.kind!=='accepted')operationDiagnostic('warn','OTP_SEND_UNCONFIRMED',undefined,p.kind,result.kind);
    await txRetry(this.db,async tx=>{
      const s=await tx<Subject>('identity_otp_subject').where({subject_key:issue.key}).forUpdate().first();
      if(s?.current_challenge_id!==issue.id)return;
      const c=await tx<Challenge>('identity_otp_challenges').where({id:issue.id}).forUpdate().first();
      if(c?.state!=='pending_send'||c.send_claim_token!==issue.claim||c.config_fingerprint!==p.fingerprint)return;
      const now=await dbNow(tx);
      const ref='reference' in result&&typeof result.reference==='string'?result.reference:undefined;
      const accepted=result.kind==='accepted'&&(!issue.actor||p.kind==='aisensy'||!!ref);
      const state=now>=c.expires_at?'invalidated':accepted?'accepted':result.kind==='rejected'?'failed':'unknown_send';
      await tx('identity_otp_challenges').where({id:c.id}).update({state,send_claim_token:null,verifier_digest:state==='accepted'||state==='unknown_send'?c.verifier_digest:null,provider_ref_ciphertext:state==='accepted'&&ref?sealReference(k.reference,c.id,p.fingerprint,ref):null});
    });
    await neutralRelease(started);
    const n=await this.db.raw('SELECT clock_timestamp() AS current_time');
    const now=n.rows[0].current_time as Date;
    const devCode=this.env.AISENSY_API_KEY==='local-dev'&&issue.code?issue.code:undefined;
    return {flowRef:issue.id,expiresInSeconds:seconds(issue.expires,now),resendAfterSeconds:seconds(issue.resend,now),message:neutralMessage,...(devCode?{devCode}:{})};
  }
  async verify(flowValue:unknown,codeValue:unknown,source:string,oldToken:unknown):Promise<Login>{
    const flow=requireFlow(flowValue),code=requireCode(codeValue),{k,p}=this.config();
    const started=performance.now();await this.admit(source,'verify',k);
    const hint=await this.db<Challenge>('identity_otp_challenges').where({id:flow}).first('subject_key','user_id');
    if(!hint){if(p.kind==='msg91')await neutralRelease(started);throw invalidCode();}
    const initial=await txRetry(this.db,async(tx):Promise<Decision<Login|RemoteVerify>>=>{
      await guard(tx);
      const actor=hint.user_id?await actorFor(tx,{id:hint.user_id}):undefined;
      const s=await tx<Subject>('identity_otp_subject').where({subject_key:hint.subject_key}).forUpdate().first();
      if(!s)return fault(invalidCode());
      const c=s.current_challenge_id===flow?await tx<Challenge>('identity_otp_challenges').where({id:flow}).forUpdate().first():undefined;
      const now=await dbNow(tx),w=windowCounter(now,s.verify_window_start,s.verify_count,900);
      await tx('identity_otp_subject').where({subject_key:s.subject_key}).update({verify_window_start:w.start,verify_count:Math.min(P.subjectVerify15m,w.count+1)});
      if(w.count>=P.subjectVerify15m)return fault(waitFault(seconds(plus(w.start,900),now)));
      if(s.current_challenge_id!==flow)return fault(invalidCode());
      if(!c||c.config_fingerprint!==p.fingerprint||c.provider!==p.kind||c.expires_at<=now||c.attempt_count>=P.attempts)return fault(invalidCode());
      if(c.state==='verification_pending'){
        if(c.verify_claim_until&&c.verify_claim_until>now)return fault(pending());
        await tx('identity_otp_challenges').where({id:flow}).update(invalidated);return fault(invalidCode());
      }
      if(c.state!=='accepted'&&!(p.kind==='aisensy'&&c.state==='unknown_send'))return fault(invalidCode());
      const count=c.attempt_count+1;
      await tx('identity_otp_challenges').where({id:flow}).update({attempt_count:count});
      const validActor=actor&&c.user_id===actor.user.id&&String(c.user_security_version)===String(actor.user.security_version)&&equal(subjectKey(k.subject,actor.user.mobile_e164),s.subject_key);
      if(!validActor){if(count>=P.attempts)await tx('identity_otp_challenges').where({id:flow}).update(invalidated);return fault(invalidCode());}
      if(p.kind==='aisensy'){
        const v=verifier(k.verifier,flow,s.subject_key,p.fingerprint,code);
        if(c.verifier_digest&&equal(c.verifier_digest,v))return value(await createSession(tx,actor,c,now,k,oldToken));
        if(count>=P.attempts)await tx('identity_otp_challenges').where({id:flow}).update(invalidated);
        return fault(invalidCode());
      }
      if(!c.provider_ref_ciphertext)return fault(invalidCode());
      let reference:string;
      try{reference=openReference(k.reference,flow,p.fingerprint,c.provider_ref_ciphertext);}catch{await tx('identity_otp_challenges').where({id:flow}).update(invalidated);return fault(invalidCode());}
      const claim=randomUUID();
      await tx('identity_otp_challenges').where({id:flow}).update({state:'verification_pending',verify_claim_token:claim,verify_claim_until:plus(now,P.verifyLeaseSeconds)});
      return value({claim,challenge:c,actor,reference});
    });
    if('fault' in initial){if(p.kind==='msg91'&&initial.fault.status===401)await neutralRelease(started);throw initial.fault;}
    if('token' in initial.value){if(validToken(oldToken))this.policyStreams.revokeSession(sessionDigest(oldToken).toString('hex'));return initial.value;}
    const remote=initial.value;
    const outcome=await p.verify(remote.actor.user.mobile_e164,remote.reference,code);
    if(outcome==='unknown'||outcome==='unavailable')operationDiagnostic('warn','OTP_VERIFY_UNCONFIRMED',undefined,p.kind,outcome);
    const finished=await txRetry(this.db,async(tx):Promise<Decision<Login>>=>{
      await guard(tx);
      const a=await actorFor(tx,{id:remote.actor.user.id});
      const s=await tx<Subject>('identity_otp_subject').where({subject_key:hint.subject_key}).forUpdate().first();
      if(s?.current_challenge_id!==flow)return fault(invalidCode());
      const c=await tx<Challenge>('identity_otp_challenges').where({id:flow}).forUpdate().first(),now=await dbNow(tx);
      if(!c||c.state!=='verification_pending'||c.verify_claim_token!==remote.claim)return fault(invalidCode());
      const match=outcome==='match'&&a&&c.user_id===a.user.id&&String(c.user_security_version)===String(a.user.security_version)&&equal(subjectKey(k.subject,a.user.mobile_e164),s.subject_key)&&c.provider===p.kind&&c.config_fingerprint===p.fingerprint&&c.expires_at>now&&c.verify_claim_until&&c.verify_claim_until>now;
      if(match)return value(await createSession(tx,a,c,now,k,oldToken));
      if(outcome==='no_match'&&a&&c.attempt_count<P.attempts&&c.expires_at>now&&c.verify_claim_until&&c.verify_claim_until>now&&c.config_fingerprint===p.fingerprint&&String(c.user_security_version)===String(a.user.security_version))await tx('identity_otp_challenges').where({id:flow}).update({state:'accepted',verify_claim_token:null,verify_claim_until:null});
      else await tx('identity_otp_challenges').where({id:flow}).update(invalidated);
      return fault(invalidCode());
    });
    if('fault' in finished)await neutralRelease(started);
    const login=unwrap(finished);if(validToken(oldToken))this.policyStreams.revokeSession(sessionDigest(oldToken).toString('hex'));return login;
  }
  /** All protected owner calls must use this transaction, never a cached browser role. */
  async authorize<T>(token:unknown,options:{exclusive?:boolean;mutation?:boolean;csrf?:unknown;actions?:readonly string[];interactive?:boolean;touchSession?:boolean},work:(tx:Tx,actor:AuthorizedIdentity)=>Promise<T>):Promise<T>{
    if(!validToken(token))throw notSignedIn();
    const key=this.sessionKey(),d=sessionDigest(token);
    if(options.mutation&&!csrfMatches(key,token,options.csrf))throw new ApiFault(403,{code:'CSRF_DENIED',message:'Refresh this page and try again.'});
    const retryForTouch=Symbol('retry-session-touch');
    let policyChanged=false,committedChanges:WorkspaceChange[]=[];
    const run=(forceWriteLock:boolean)=>txRetry(this.db,async tx=>{
      policyChanged=false;committedChanges=[];
      const g=await guard(tx,options.exclusive===true);
      const hint=await tx<Session>('identity_sessions').where({token_digest:d}).first('user_id');
      if(!hint)throw notSignedIn();
      const a=await actorFor(tx,{id:hint.user_id});
      if(!a)throw notSignedIn();
      const candidate=await tx<Session>('identity_sessions').where({token_digest:d}).first(),beforeLock=await dbNow(tx);
      if(!candidate||!sessionValid(candidate,a,beforeLock))throw notSignedIn();
      const active=options.touchSession!==false&&(options.mutation===true||options.interactive===true&&!isPassiveReadRequest());
      const writeLock=forceWriteLock||options.mutation===true||shouldTouchSession(candidate,a,beforeLock,active);
      const query=tx<Session>('identity_sessions').where({token_digest:d});
      const row=await (writeLock?query.forUpdate():query.forShare()).first();
      const now=await dbNow(tx); // A lock wait must never extend an expired session.
      if(!row||!sessionValid(row,a,now))throw notSignedIn();
      bindObservedActor(digest(key,'operation-observability-actor',a.user.id).toString('hex').slice(0,32));
      const touch=shouldTouchSession(row,a,now,active);
      // Never upgrade a shared row lock in place: roll back before owner work and retry once.
      if(touch&&!writeLock)throw retryForTouch;
      const actions=await actionsFor(tx,a,this.portalCheck);
      if(options.actions?.some(action=>!actions.includes(action)))throw new ApiFault(403,{code:'ACCESS_DENIED',message:'You do not have permission to perform this action. Contact your administrator.'});
      if(touch)await tx('identity_sessions').where({token_digest:d}).update({last_seen_at:now});
      const collected=options.mutation?beginWorkspaceChanges(tx):undefined;
      try{
        const result=await work(tx,{...a,actions,policyVersion:String(g.policy_version)});
        if(options.exclusive&&options.mutation){const next=await tx<Guard>('identity_security_guard').where({id:1}).first('policy_version');policyChanged=!!next&&String(next.policy_version)!==String(g.policy_version);}
        committedChanges=collected?[...collected.values()]:[];
        return result;
      }finally{if(collected)finishWorkspaceChanges(tx);}
    });
    let result:T;try{result=await run(false);}catch(error){if(error!==retryForTouch)throw error;result=await run(true);}
    if(policyChanged)this.policyStreams.invalidatePolicy();
    else if(committedChanges.length)this.policyStreams.publish(committedChanges);
    return result;
  }
  async openPolicyStream(token:unknown,response:PolicyStreamResponse){
    if(!validToken(token))throw notSignedIn();
    const epoch=this.policyStreams.epoch,session=sessionDigest(token).toString('hex');
    const binding=await this.authorize(token,{interactive:false},async(tx,a)=>{
      const row=await tx<Session>('identity_sessions').where({token_digest:sessionDigest(token)}).first('expires_at','last_seen_at');
      if(!row)throw notSignedIn();
      const scope=this.streamScope?await this.streamScope(tx,a):{all:false,locations:new Set<string>()};
      const checked=await dbNow(tx);
      return {session,actor:a.user.id,epoch,ttlMs:Math.max(0,Math.min(row.expires_at.getTime(),row.last_seen_at.getTime()+1800000)-checked.getTime()),audience:{actions:[...a.actions],scope}};
    });
    if(this.policyStreams.attach(response,binding)==='full')throw new ApiFault(503,{code:'LIVE_REFRESH_UNAVAILABLE',message:'Live updates are temporarily unavailable. Use Refresh to check the latest information.'});
  }
  async me(token:unknown,interactive=false){
    if(!validToken(token))throw notSignedIn();
    const key=this.sessionKey();
    return this.authorize(token,{interactive},async(_tx,a)=>({
      user:safeSelf(a,[...a.actions]),csrfToken:csrfToken(key,token),policyVersion:a.policyVersion,
      deliveredActions:[...a.actions],navigation:prioritizeLanding([...reportNavigation(a.actions),...(a.actions.includes('finance.providers.view')?[{label:'Finance providers',path:'/administration/finance-providers',allowedActions:['finance.providers.view']}]:[]),...(a.actions.includes('identity.users.view')?[{label:'Users',path:'/administration/users',allowedActions:['identity.users.view']}]:[]),...(a.actions.includes('identity.roles.view')?[{label:'Roles',path:'/administration/roles',allowedActions:['identity.roles.view']}]:[]),...(['locations.view','locations.create','locations.registration.view','locations.registration.manage'].some(k=>a.actions.includes(k))?[{label:'Locations',path:'/administration/locations',allowedActions:[['locations.view','locations.create','locations.registration.view','locations.registration.manage'].find(k=>a.actions.includes(k))!]}]:[]),...(['employees.view','employees.create'].some(k=>a.actions.includes(k))?[{label:'Employees',path:'/employees',allowedActions:[['employees.view','employees.create'].find(k=>a.actions.includes(k))!]}]:[]),...(['attendance.records.view','attendance.settings.view','attendance.roster.view','attendance.own.mark','attendance.own.history'].some(k=>a.actions.includes(k))?[{label:'Attendance',path:'/attendance',allowedActions:[['attendance.records.view','attendance.settings.view','attendance.roster.view','attendance.own.mark','attendance.own.history'].find(k=>a.actions.includes(k))!]}]:[]),...(['products.master.view','products.master.create'].some(k=>a.actions.includes(k))?[{label:'Products',path:'/products',allowedActions:[['products.master.view','products.master.create'].find(k=>a.actions.includes(k))!]}]:[]),...(a.actions.includes('leads.view')?[{label:'Leads',path:'/leads',allowedActions:['leads.view']}]:[]),...(a.actions.includes('complaints.view')?[{label:'Complaints',path:'/complaints',allowedActions:['complaints.view']}]:[]),...(a.actions.includes('journals.view')?[{label:'Manual journals',path:'/journals',allowedActions:['journals.view']}]:[]),...(a.actions.includes('journals.accounts.view')?[{label:'Basic accounts',path:'/journals/accounts',allowedActions:['journals.accounts.view']}]:[]),...(['purchase_returns.view','purchase_returns.lookup','locations.context'].every(k=>a.actions.includes(k))?[{label:'Purchase returns',path:'/purchase-returns',allowedActions:['purchase_returns.view','purchase_returns.lookup','locations.context']}]:[]),...(['purchase_returns.view','purchase_returns.history'].every(k=>a.actions.includes(k))?[{label:'Purchase return history',path:'/purchase-returns/history',allowedActions:['purchase_returns.view','purchase_returns.history']}]:[]),...(['sales_returns.view','sales_returns.lookup','locations.context'].every(k=>a.actions.includes(k))?[{label:'Sales returns',path:'/sales-returns',allowedActions:['sales_returns.view','sales_returns.lookup','locations.context']}]:[]),...(['sales_returns.view','sales_returns.history'].every(k=>a.actions.includes(k))?[{label:'Sales return history',path:'/sales-returns/history',allowedActions:['sales_returns.view','sales_returns.history']}]:[]),...(a.actions.includes('estimates.view')&&a.actions.includes('locations.context')?[{label:'Estimates',path:'/estimates',allowedActions:['estimates.view','locations.context']}]:[]),...(a.actions.includes('sales.history.view')&&a.actions.includes('locations.context')?[{label:'Sales register',path:'/sales',allowedActions:['sales.history.view','locations.context']}]:[]),...(a.actions.includes('sales.billing.manage')&&a.actions.includes('locations.context')?[{label:'Billing setup',path:'/billing/series',allowedActions:['sales.billing.manage','locations.context']}]:[]),...(['sales.pos.view','sales.pos.quote','products.pricing.view','customers.lookup','locations.context'].every(k=>a.actions.includes(k))?[{label:'Point of sale',path:'/pos',allowedActions:['sales.pos.view','sales.pos.quote','products.pricing.view','customers.lookup','locations.context']}]:[]),...(a.actions.includes('products.catalog.view')&&a.actions.includes('locations.context')?[{label:'Catalog',path:'/catalog',allowedActions:['products.catalog.view','locations.context']}]:[]),...(['customers.view','customers.lookup','customers.create','customers.edit','customers.correct_mobile'].some(k=>a.actions.includes(k))&&a.actions.includes('locations.context')?[{label:'Customers',path:'/customers',allowedActions:['locations.context',['customers.view','customers.lookup','customers.create','customers.edit','customers.correct_mobile'].find(k=>a.actions.includes(k))!]}]:[]),...(['inventory.stock.view','inventory.inward','inventory.movement.view','inventory.outward','inventory.serial.view'].some(k=>a.actions.includes(k))&&a.actions.includes('locations.context')?[{label:'Inventory',path:'/inventory',allowedActions:['locations.context',['inventory.stock.view','inventory.inward','inventory.movement.view','inventory.outward','inventory.serial.view'].find(k=>a.actions.includes(k))!]}]:[]),...(['purchases.view','purchases.create','suppliers.view','suppliers.create'].some(k=>a.actions.includes(k))&&a.actions.includes('locations.context')?[{label:'Purchases',path:'/purchases',allowedActions:['locations.context',['purchases.view','purchases.create','suppliers.view','suppliers.create'].find(k=>a.actions.includes(k))!]}]:[]),...(a.actions.includes('customers.lookup')&&a.actions.includes('locations.context')&&['wallet.credit','wallet.balance_view','wallet.history_view'].some(k=>a.actions.includes(k))?[{label:'Store credit',path:'/wallet',allowedActions:['customers.lookup','locations.context',['wallet.credit','wallet.balance_view','wallet.history_view'].find(k=>a.actions.includes(k))!]}]:[]),...(a.actions.includes('discounts.rules.view')?[{label:'Discount rules',path:'/discounts',allowedActions:['discounts.rules.view']}]:[]),...(a.actions.includes('discounts.coupons.view')?[{label:'Coupons',path:'/coupons',allowedActions:['discounts.coupons.view']}]:[]),...(['delivery.dashboard.view','delivery.bookings.view','delivery.bookings.create','delivery.types.view'].some(k=>a.actions.includes(k))?[{label:'Delivery',path:'/delivery',allowedActions:[['delivery.dashboard.view','delivery.bookings.view','delivery.bookings.create','delivery.types.view'].find(k=>a.actions.includes(k))!]}]:[]),...(a.actions.includes('stock_transfers.view')?[{label:'Stock transfers',path:'/stock-transfers',allowedActions:['stock_transfers.view']}]:[]),...(a.actions.includes('attendance.payroll.view')?[{label:'Monthly payroll',path:'/attendance/payroll',allowedActions:['attendance.payroll.view']}]:[]),...(a.actions.includes('attendance.payroll_policy.view')?[{label:'Payroll settings',path:'/attendance/payroll/policy',allowedActions:['attendance.payroll_policy.view']}]:[]),...(a.actions.includes('products.tax.view')?[{label:'Tax settings',path:'/tax-policies',allowedActions:['products.tax.view']}]:[]),...(a.actions.includes('attendance.own.payslips')&&a.actions.includes('employees.portal.access')?[{label:'My payslips',path:'/attendance/me/payslips',allowedActions:['employees.portal.access','attendance.own.payslips']}]:[]),...(a.actions.includes('employees.portal.access')?[{label:'Employee portal',path:'/employee-portal',allowedActions:['employees.portal.access']}]:[]),...(a.actions.includes('locations.context')?[{label:'Working location',path:'/working-location',allowedActions:['locations.context']}]:[])],a.role.template_key),
    }));
  }
  async logout(token:unknown,csrf:unknown){
    if(!validToken(token))return;
    const k=this.sessionKey();
    const d=sessionDigest(token);
    await txRetry(this.db,async tx=>{
      await guard(tx);
      const hint=await tx<Session>('identity_sessions').where({token_digest:d}).first('user_id');
      if(!hint)return;
      const a=await actorFor(tx,{id:hint.user_id});
      const s=await tx<Session>('identity_sessions').where({token_digest:d}).forUpdate().first(),now=await dbNow(tx);
      if(!s||!a||!sessionValid(s,a,now))return;
      if(!csrfMatches(k,token,csrf))throw new ApiFault(403,{code:'CSRF_DENIED',message:'Refresh this page and try again.'});
      await tx('identity_sessions').where({token_digest:d}).update({revoked_at:now});
    });
    this.policyStreams.revokeSession(d.toString('hex'));
  }
}
