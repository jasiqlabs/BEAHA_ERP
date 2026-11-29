const MAX=9223372036854775807n;
export class PosResponseError extends Error{constructor(){super('The sales response could not be confirmed. Refresh and try again.');}}
export function bad():never{throw new PosResponseError();}
export function obj(v:unknown,allowed:readonly string[]){if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).some(k=>!allowed.includes(k)))return bad();return v as Record<string,unknown>;}
export function text(v:unknown,max=500){if(typeof v!=='string'||!v.trim()||v.length>max)return bad();return v;}
export function ref(v:unknown){const s=text(v,36);if(!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(s))return bad();return s;}
export function minor(v:unknown){if(typeof v!=='string'||!/^(0|[1-9][0-9]{0,18})$/.test(v)||BigInt(v)>MAX)return bad();return v;}
export function quantity(v:unknown,positive=false){if(typeof v!=='string'||!/^(0|[1-9][0-9]{0,11})(?:\.[0-9]{1,6})?$/.test(v)||positive&&/^0(?:\.0+)?$/.test(v))return bad();return v;}
export function list<T>(v:unknown,max:number,parse:(x:unknown)=>T){if(!Array.isArray(v)||v.length>max)return bad();return v.map(parse);}
export function unique(a:readonly string[]){if(new Set(a).size!==a.length)return bad();}
