/** Stable safe HTTP error envelope. Only developer-defined business copy enters ApiFault. */
export type SafeError = { code: string; message: string; field?: string; supportRef?: string; retryAfterSeconds?: number };
export type ErrorEnvelope = { error: SafeError };
const messages: Record<number, string> = {
  400: 'Check the request and try again.',
  401: 'Sign in to continue.',
  403: 'You do not have permission for this action.',
  404: 'This page or record is unavailable.',
  405: 'This action is unavailable.',
  408: 'The request timed out. Try again.',
  409: 'This information has changed. Refresh and try again.',
  413: 'The request is too large.',
  415: 'This request format is unsupported.',
  422: 'Check the entered information and try again.',
  429: 'Too many requests. Wait before trying again.',
  503: 'Service is temporarily unavailable. Please try again later.',
};
export class ApiFault extends Error {
  readonly status: number;
  readonly safe: SafeError;
  constructor(status: number, safe: SafeError) {
    super(safe.message);
    this.name = 'ApiFault';
    this.status = status;
    this.safe = Object.freeze({...safe});
  }
}
export function safeHttpError(status: number): {status: number; body: ErrorEnvelope} {
  const known = Object.hasOwn(messages, status);
  return {
    status: known ? status : 500,
    body: {error: {code: known ? 'HTTP_' + status : 'UNEXPECTED',
      message: messages[status] ?? 'Something went wrong. Please try again later.'}},
  };
}

/** Defence at the public boundary, not a substitute for explicit owner
 * business copy. Refuse recognizable internal diagnostics and identifiers. */
export function safeBusinessMessage(v:unknown):v is string{
 return typeof v==='string'&&v.trim().length>0&&v.length<=1000&&!/[\u0000-\u001f\u007f-\u009f]/u.test(v)
  &&!/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/i.test(v)
  &&!/\b(?:SQLSTATE|ECONNRESET|ECONNREFUSED|ETIMEDOUT|ENOTFOUND|TypeError|ReferenceError|SyntaxError|RangeError|UnhandledPromiseRejection|stack trace|duplicate key value|foreign key constraint|violates (?:check|unique|not-null) constraint|relation .+ does not exist|cannot read properties of (?:undefined|null))\b/i.test(v)
  &&!/\b(?:INSERT INTO|DELETE FROM|SELECT .+ FROM|UPDATE .+ SET)\b/.test(v)
  &&!/(?:postgres(?:ql)?:\/\/|at [\w.$<>]+ \([^)]*:\d+:\d+\)|\bBearer\s+[A-Za-z0-9._-]+)/i.test(v);
}
export function publicFault(status:number,details:SafeError):SafeError{
 const fallback=safeHttpError(status).body.error;
 return {code:/^[A-Z][A-Z0-9_]{0,79}$/.test(details.code)?details.code:fallback.code,
  message:safeBusinessMessage(details.message)?details.message:fallback.message,
  ...(typeof details.field==='string'&&/^[A-Za-z][A-Za-z0-9_.\[\]-]{0,79}$/.test(details.field)?{field:details.field}:{}),
  ...(typeof details.retryAfterSeconds==='number'&&Number.isSafeInteger(details.retryAfterSeconds)&&details.retryAfterSeconds>=0?{retryAfterSeconds:details.retryAfterSeconds}:{})};
}

/** Express uses Node's ServerResponse. A late failure must not normally end
 * a partially delivered document; a finished response must not be disturbed. */
export function abortIncompleteResponse(response:{writableFinished:boolean;destroyed:boolean;destroy():unknown}):void{
 if(!response.writableFinished&&!response.destroyed)response.destroy();
}
