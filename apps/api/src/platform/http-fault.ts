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
