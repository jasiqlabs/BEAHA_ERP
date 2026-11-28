import {createHmac} from 'node:crypto';
import {isIP} from 'node:net';
import {ApiFault} from '../../platform/http-fault.ts';

export const ACTOR_LOOKUP_LIMIT=60;
export const DEFAULT_SOURCE_LIMIT=600;
export function sourceLimit(value:unknown):number{
  if(value===undefined)return DEFAULT_SOURCE_LIMIT;
  if(typeof value!=='string'||!/^[1-9][0-9]{1,3}$/.test(value)||Number(value)<60||Number(value)>6000)
    throw new ApiFault(503,{code:'CUSTOMER_LOOKUP_UNAVAILABLE',message:'Customer lookup is temporarily unavailable. Contact your administrator.'});
  return Number(value);
}
function unavailable():never{
  throw new ApiFault(503,{code:'CUSTOMER_LOOKUP_UNAVAILABLE',message:'Customer lookup is temporarily unavailable. Try again later.'});
}
/** Actual server-derived address only, not raw forwarded headers. Canonicalize mapped IPv4. */
export function canonicalCustomerSource(value:unknown):string{
  if(typeof value!=='string'||!isIP(value))return unavailable();
  if(isIP(value)===4)return value;
  let canonical:string;
  try{canonical=new URL('http://['+value+']/').hostname.slice(1,-1);}catch{return unavailable();}
  const mapped=canonical.match(/^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
  if(mapped){const a=parseInt(mapped[1],16),b=parseInt(mapped[2],16);return [a>>8,a&255,b>>8,b&255].join('.');}
  return canonical;
}
export function customerSourceBucket(key:Buffer,value:unknown):string{
  return createHmac('sha256',key).update(JSON.stringify(['customers-lookup-source-v1',canonicalCustomerSource(value)])).digest('hex').slice(0,4);
}
export function lookupWait():ApiFault{
  return new ApiFault(429,{code:'CUSTOMER_LOOKUP_LIMIT',message:'Too many customer lookups. Wait before trying again.',retryAfterSeconds:60});
}
