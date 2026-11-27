// Generated from API-owned http-schema.ts. Do not edit.
export type ApiError = { code: string; message: string; field?: string; supportRef?: string; retryAfterSeconds?: number; };
export type ErrorEnvelope = { error: ApiError; };
export type LiveHealth = { status: "alive"; };
export type ReadyHealth = { status: "ready"; };
export type OtpRequest = { mobile: string; };
export type OtpResend = { flowRef: string; };
export type OtpVerify = { flowRef: string; code: string; };
export type OtpFlow = { flowRef: string; expiresInSeconds: number; resendAfterSeconds: number; message: string; };
export type Self = { id: string; name: string; mobileDisplay: string; roleName: string; canUseOperations: boolean; };
export type AuthResult = { user: Self; csrfToken: string; };
export type NavItem = { label: string; path: string; allowedActions: Array<string>; };
export type AuthMe = { user: Self; csrfToken: string; policyVersion: string; deliveredActions: Array<string>; navigation: Array<NavItem>; };
export type EmptyRequest = {  };
