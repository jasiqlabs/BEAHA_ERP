import type { ApiError } from '@beaha/contracts';
export class RequestFault extends Error {
  readonly status: number;
  readonly details: ApiError;
  constructor(status: number, details: ApiError) {
    super(details.message);
    this.name = 'RequestFault';
    this.status = status;
    this.details = details;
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
  if (init.body != null && !(init.body instanceof FormData)) headers.set('Content-Type','application/json');
  let result: Response;
  try {
    result = await fetch('/api/v1'+path,{...init,headers,credentials:'same-origin',cache:'no-store',redirect:'error'});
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
