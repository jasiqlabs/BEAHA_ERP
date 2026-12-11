/** Pure BE-01 session policy; caller supplies authoritative DB time and current locked actor. */
export const SESSION_MAX_SECONDS=43200;
export const SESSION_IDLE_SECONDS=7200;
const LEGACY_MAX_SECONDS=28800;
const LEGACY_IDLE_SECONDS=1800;
export function sessionIdleMs(s:{issued_at:Date;expires_at:Date}):number{
  // Do not revive sessions already expired under the original policy.
  return (s.expires_at.getTime()-s.issued_at.getTime()<=LEGACY_MAX_SECONDS*1000?LEGACY_IDLE_SECONDS:SESSION_IDLE_SECONDS)*1000;
}
export function sessionDeadlineMs(s:{issued_at:Date;expires_at:Date;last_seen_at:Date}):number{
  return Math.min(s.expires_at.getTime(),s.last_seen_at.getTime()+sessionIdleMs(s));
}
export type SessionBinding = Readonly<{
  user_security_version:string;role_id:string;role_auth_epoch:string;
  issued_at:Date;expires_at:Date;last_seen_at:Date;revoked_at:Date|null;
}>;
export type CurrentBinding = Readonly<{
  user:{security_version:string;active:boolean};
  role:{id:string;auth_epoch:string;active:boolean};
}>;
export function sessionValid(s:SessionBinding,a:CurrentBinding,now:Date):boolean{
  return a.user.active&&a.role.active&&!s.revoked_at&&
    s.role_id===a.role.id&&String(s.role_auth_epoch)===String(a.role.auth_epoch)&&
    String(s.user_security_version)===String(a.user.security_version)&&
    sessionDeadlineMs(s)>now.getTime();
}
export function shouldTouchSession(s:SessionBinding,a:CurrentBinding,now:Date,active:boolean):boolean{
  return active&&sessionValid(s,a,now)&&s.last_seen_at.getTime()<=now.getTime()-60000;
}
export function activeMeRequest(headers:Readonly<Record<string,string|string[]|undefined>>):boolean{
  return headers['x-beaha-activity']==='interactive'&&headers['sec-fetch-site']==='same-origin';
}
export function browserCookie(headers:Readonly<Record<string,string|string[]|undefined>>):string|undefined{
  const header=headers.cookie;
  if(typeof header!=='string'||header.length>8192)return;
  const matches=header.split(';').map(v=>v.trim()).filter(v=>v.startsWith('__Host-beaha_session='));
  if(matches.length!==1)return;
  const token=matches[0].slice('__Host-beaha_session='.length);
  return /^[A-Za-z0-9_-]{43}$/.test(token)?token:undefined;
}
export function sessionCookie(token:string,maxAge:0|typeof SESSION_MAX_SECONDS):string{
  if(maxAge===SESSION_MAX_SECONDS&&!/^[A-Za-z0-9_-]{43}$/.test(token))throw new Error('Invalid session cookie');
  if(maxAge===0&&token!=='')throw new Error('Invalid cleared session cookie');
  return '__Host-beaha_session='+token+'; Path=/; Max-Age='+maxAge+'; HttpOnly; Secure; SameSite=Lax';
}
