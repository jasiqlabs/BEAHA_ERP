import { createHmac, createHash, randomInt, randomBytes, timingSafeEqual, createCipheriv, createDecipheriv } from 'node:crypto';
import { isIP } from 'node:net';
import { ApiFault } from '../../platform/http-fault.ts';
import {SESSION_MAX_SECONDS,SESSION_IDLE_SECONDS} from './session-policy.ts';

export const OTP_POLICY = Object.freeze({
  expiresSeconds: 300, resendSeconds: 60, attempts: 5, subjectSend15m: 5,
  subjectSend24h: 10, subjectVerify15m: 10, sourceSend15m: 30, sourceVerify15m: 60,
  globalSend1m: 120, globalVerify1m: 240, providerDeadlineMs: 10000,
  neutralReleaseMs: 10500, verifyLeaseSeconds: 15, sessionSeconds: SESSION_MAX_SECONDS,
  idleSeconds: SESSION_IDLE_SECONDS,
});
export type ProviderKind = 'aisensy' | 'msg91';
export const neutralMessage = 'If this number is registered and active, a code may arrive. Check messages or try again when allowed.';
export function unavailable() {
  return new ApiFault(503,{code:'SIGN_IN_UNAVAILABLE',message:'Sign-in is temporarily unavailable. Please try again later.'});
}
export function invalidCode() {
  return new ApiFault(401,{code:'CODE_INVALID',message:'This code is invalid or expired. Request a new code when available.'});
}
export function waitFault(seconds: number) {
  return new ApiFault(429,{code:'WAIT',message:'Please wait before trying again.',retryAfterSeconds:Math.max(1,Math.ceil(seconds))});
}
export function normalizeMobile(value: unknown): string {
  if (typeof value === 'string' && /^[+0-9 ()-]{1,40}$/.test(value)) {
    const compact = value.replace(/[ ()-]/g,'');
    const number = /^[6-9][0-9]{9}$/.test(compact) ? '+91'+compact : compact;
    if (/^\+91[6-9][0-9]{9}$/.test(number)) return number;
  }
  throw new ApiFault(422,{code:'MOBILE_INVALID',field:'mobile',message:'Enter a valid 10-digit Indian mobile number.'});
}
export function requireCode(value: unknown): string {
  if (typeof value !== 'string' || !/^[0-9]{6}$/.test(value)) throw new ApiFault(422,{code:'CODE_FORMAT',field:'code',message:'Enter the six-digit verification code.'});
  return value;
}
export function requireFlow(value: unknown): string {
  if (typeof value !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)) throw invalidCode();
  return value.toLowerCase();
}
export function requireBody(value: unknown, keys: readonly string[]): Record<string,unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).length !== keys.length || keys.some(k=>!Object.hasOwn(value,k)))
    throw new ApiFault(400,{code:'INVALID_REQUEST',message:'Check the request and try again.'});
  return value as Record<string,unknown>;
}
export function requireOrigin(actual: unknown, configured: string, fetchSite: unknown, contentType: unknown) {
  const match = actual === configured ||
    (typeof actual === 'string' && ['http://127.0.0.1:5173', 'http://localhost:5173'].includes(actual) && ['http://127.0.0.1:5173', 'http://localhost:5173'].includes(configured));
  if (!configured || !match || fetchSite === 'cross-site') throw new ApiFault(403,{code:'ORIGIN_DENIED',message:'This request is not allowed.'});
  if (typeof contentType !== 'string' || !/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(contentType)) throw new ApiFault(415,{code:'INVALID_CONTENT',message:'This request format is unsupported.'});
}
export function sourceAddress(value: unknown): string {
  if (typeof value !== 'string' || !isIP(value)) throw unavailable();
  if(isIP(value)===4)return value;
  let canonical:string;
  try{canonical=new URL('http://['+value+']/').hostname.slice(1,-1);}catch{throw unavailable();}
  const mapped=canonical.match(/^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
  if(mapped){const a=parseInt(mapped[1],16),b=parseInt(mapped[2],16);return [a>>8,a&255,b>>8,b&255].join('.');}
  return canonical;
}
export function secret(value: string | undefined): Buffer | undefined {
  return value && /^[0-9a-f]{64}$/i.test(value) ? Buffer.from(value,'hex') : undefined;
}
export function digest(key: Buffer, ...parts: string[]): Buffer {
  return createHmac('sha256',key).update(JSON.stringify(parts)).digest();
}
export function subjectKey(key: Buffer, mobile: string): Buffer { return digest(key,'otp-subject',mobile); }
export function verifier(key: Buffer, flow: string, subject: Buffer, fingerprint: string, code: string): Buffer {
  return digest(key,'sign_in',flow,subject.toString('hex'),fingerprint,code);
}
export function equal(left: Buffer, right: Buffer): boolean {
  return left.length===right.length && timingSafeEqual(left,right);
}
export function newOtp(): string { return randomInt(1000000).toString().padStart(6,'0'); }
export function newSession(): string { return randomBytes(32).toString('base64url'); }
export function sessionDigest(token: string): Buffer { return createHash('sha256').update(token).digest(); }
export function csrfToken(key: Buffer, token: string): string { return digest(key,'csrf',sessionDigest(token).toString('hex')).toString('base64url'); }
export function csrfMatches(key: Buffer, token: string, candidate: unknown): boolean {
  return typeof candidate==='string' && /^[A-Za-z0-9_-]{43}$/.test(candidate) && equal(Buffer.from(csrfToken(key,token)),Buffer.from(candidate));
}
export function sealReference(key: Buffer, flow: string, fingerprint: string, reference: string): Buffer {
  if (!reference || Buffer.byteLength(reference)>4000) throw unavailable();
  const iv=randomBytes(12), cipher=createCipheriv('aes-256-gcm',key,iv);
  cipher.setAAD(Buffer.from(JSON.stringify([flow,fingerprint])));
  const body=Buffer.concat([cipher.update(reference,'utf8'),cipher.final()]);
  return Buffer.concat([iv,cipher.getAuthTag(),body]);
}
export function openReference(key: Buffer, flow: string, fingerprint: string, ciphertext: Buffer): string {
  const decipher=createDecipheriv('aes-256-gcm',key,ciphertext.subarray(0,12));
  decipher.setAAD(Buffer.from(JSON.stringify([flow,fingerprint])));
  decipher.setAuthTag(ciphertext.subarray(12,28));
  return Buffer.concat([decipher.update(ciphertext.subarray(28)),decipher.final()]).toString('utf8');
}
export function windowCounter(now: Date, start: Date, count: number, spanSeconds: number) {
  return now.getTime()-start.getTime()>=spanSeconds*1000 ? {start:now,count:0} : {start,count};
}
export async function neutralRelease(started: number): Promise<void> {
  const wait=OTP_POLICY.neutralReleaseMs-(performance.now()-started);
  if (wait>0) await new Promise<void>(resolve=>setTimeout(resolve,wait));
}
