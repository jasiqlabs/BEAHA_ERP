import type { ApiError } from '@beaha/contracts';
/** UI message boundary. Typed business faults and local validation only;
 * never render an arbitrary Error, driver failure or raw transport message. */
const fallbackMessage='The request could not be confirmed. Please try again later.';
export function safeDisplayMessage(value:unknown,fallback=fallbackMessage){
 if(typeof value!=='string'||!value.trim()||value.length>1000||/[\u0000-\u001f\u007f-\u009f]/u.test(value)
  ||/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/i.test(value)
  ||/\b(?:SQLSTATE|ECONNRESET|ECONNREFUSED|ETIMEDOUT|ENOTFOUND|TypeError|ReferenceError|SyntaxError|RangeError|UnhandledPromiseRejection|stack trace|duplicate key value|foreign key constraint|violates (?:check|unique|not-null) constraint|relation .+ does not exist|cannot read properties of (?:undefined|null))\b/i.test(value)
  ||/\b(?:INSERT INTO|DELETE FROM|SELECT .+ FROM|UPDATE .+ SET)\b/.test(value)
  ||/(?:postgres(?:ql)?:\/\/|at [\w.$<>]+ \([^)]*:\d+:\d+\)|\bBearer\s+[A-Za-z0-9._-]+)/i.test(value))return fallback;
 return value;
}
export function safeSupportReference(v:unknown):string|undefined{return typeof v==='string'&&/^[0-9A-F]{12}$/.test(v)?v:undefined;}
function safeDetails(details:ApiError):ApiError{
 const supportRef=safeSupportReference(details.supportRef);
 return {code:typeof details.code==='string'&&/^[A-Z][A-Z0-9_]{0,79}$/.test(details.code)?details.code:'UNAVAILABLE',message:safeDisplayMessage(details.message),
  ...(typeof details.field==='string'&&/^[A-Za-z][A-Za-z0-9_.\[\]-]{0,79}$/.test(details.field)?{field:details.field}:{}),
  ...(supportRef?{supportRef}:{}),
  ...(typeof details.retryAfterSeconds==='number'&&Number.isSafeInteger(details.retryAfterSeconds)&&details.retryAfterSeconds>=0?{retryAfterSeconds:details.retryAfterSeconds}:{})};
}
export class FormInputFault extends Error {
 constructor(message:string){super(safeDisplayMessage(message,'Review the entered information.'));this.name='FormInputFault';}
}
export function formInputMessage(error:unknown,fallback:string){return error instanceof FormInputFault?safeDisplayMessage(error.message,fallback):fallback;}
export class RequestFault extends Error {
  readonly status: number;
  readonly details: ApiError;
  constructor(status: number, details: ApiError) {
    const safe=safeDetails(details);
    super(safe.message);
    this.name = 'RequestFault';
    this.status = status;
    this.details = safe;
  }
}
function parseError(value: unknown): ApiError | undefined {
  if (!value || typeof value !== 'object' || !('error' in value)) return;
  const e = value.error;
  if (!e || typeof e !== 'object' || !('code' in e) || !('message' in e) ||
      typeof e.code !== 'string' || typeof e.message !== 'string') return;
  return {code:e.code,message:e.message,
    ...('field' in e && typeof e.field === 'string' ? {field:e.field} : {}),
    ...('supportRef' in e && typeof e.supportRef === 'string' ? {supportRef:e.supportRef} : {}),
    ...('retryAfterSeconds' in e && typeof e.retryAfterSeconds === 'number' && Number.isSafeInteger(e.retryAfterSeconds) && e.retryAfterSeconds >= 0 ? {retryAfterSeconds:e.retryAfterSeconds} : {})};
}
/** No URL supplied by the server or external caller is followed. No credentials persisted. */
export async function requestJson(path: string, init: RequestInit = {}): Promise<unknown> {
  if (!/^\/[a-zA-Z0-9/_-]+(?:\?[^#]*)?$/.test(path) || path.startsWith('//') || path.split('?',1)[0].includes('..')) {
    throw new RequestFault(0,{code:'INVALID_ROUTE',message:'This action is unavailable.'});
  }
  const headers = new Headers(init.headers);
  headers.set('Accept','application/json');
  // JSON reads may be triggered by passive invalidation or reconnect. Only
  // the trusted UI activity path explicitly marks /auth/me interactive.
  const method=(init.method??'GET').toUpperCase();
  if((method==='GET'||method==='HEAD')&&!(path==='/auth/me'&&headers.get('X-BEAHA-Activity')==='interactive'))headers.set('X-BEAHA-Activity','passive');
  if (init.body != null && !(init.body instanceof FormData)) headers.set('Content-Type','application/json');
  let result: Response;
  try {
    const signal=init.signal??((method==='GET'||method==='HEAD')?AbortSignal.timeout(30000):undefined);
    result = await fetch('/api/v1'+path,{...init,signal,headers,credentials:'same-origin',cache:'no-store',redirect:'error'});
  } catch {
    throw new RequestFault(0,{code:'NETWORK',message:'The request could not be confirmed. Check your connection before trying again.'});
  }
  if (result.status === 204) return undefined;
  let body: unknown;
  try { body = await result.json(); } catch { body = undefined; }
  if (!result.ok) throw new RequestFault(result.status,parseError(body) ?? {code:'UNAVAILABLE',message:'The request could not be confirmed. Please try again later.'});
  // A successful HTTP status without a usable response does not establish whether a write committed.
  if (body === undefined) throw new RequestFault(0,{code:'INVALID_RESPONSE',message:'The response could not be confirmed.'});
  return body;
}
