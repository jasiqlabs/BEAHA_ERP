// Generated from API-owned http-schema.ts. Do not edit.
export type ApiError = { code: string; message: string; field?: string; supportRef?: string; retryAfterSeconds?: number; };
export type ErrorEnvelope = { error: ApiError; };
export type LiveHealth = { status: "alive"; };
export type ReadyHealth = { status: "ready"; };
