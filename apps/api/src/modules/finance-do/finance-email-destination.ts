import {createHash} from 'node:crypto';
/** Server-owned, never supplied by a browser. No outbound email is attempted
 * by resolving a destination. Password and raw configuration stay private. */
export type FinanceEmailDestination={recipient:string;from:string;host:string;port:465|587;username:string;password:string;recipientDigest:string;transportDigest:string};
const digest=(value:unknown)=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const email=(v:unknown):v is string=>typeof v==='string'&&v.length<=254&&/^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}@[A-Za-z0-9](?:[A-Za-z0-9.-]{0,251}[A-Za-z0-9])?$/.test(v)&&!v.includes('..');
const host=(v:unknown):v is string=>typeof v==='string'&&v.length<=253&&v.split('.').every(x=>/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(x));
const str=(v:unknown,n:number):v is string=>typeof v==='string'&&v.length>0&&v.length<=n&&!/[\p{Cc}\p{Cf}\p{Cs}]/u.test(v);
const uuid=(v:string)=>/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(v);
const record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v)&&Object.getPrototypeOf(v)===Object.prototype;
const fields=['recipient','from','host','port','username','passwordEnv','credentialRevision'];
export function resolveFinanceEmailDestination(env:Readonly<Record<string,string|undefined>>,providerId:string):FinanceEmailDestination|null{
 const raw=env.BEAHA_FINANCE_EMAIL_DESTINATIONS;if(!uuid(providerId)||!raw||raw.length>65536)return null;
 let config:unknown;try{config=JSON.parse(raw);}catch{return null;}if(!record(config)||Object.keys(config).length>100||!Object.hasOwn(config,providerId))return null;
 const x=config[providerId];if(!record(x)||Object.keys(x).length!==fields.length||!fields.every(k=>Object.hasOwn(x,k))||!email(x.recipient)||!email(x.from)||!host(x.host)||(x.port!==465&&x.port!==587)||!str(x.username,256)||typeof x.passwordEnv!=='string'||!/^BEAHA_FINANCE_SMTP_SECRET_[A-Z0-9_]{1,48}$/.test(x.passwordEnv)||typeof x.credentialRevision!=='string'||!/^[a-f0-9]{64}$/.test(x.credentialRevision))return null;
 const password=env[x.passwordEnv];if(!str(password,2048))return null;
 const recipient=x.recipient,from=x.from,server=x.host.toLowerCase(),port=x.port,username=x.username;
 return {recipient,from,host:server,port,username,password,recipientDigest:digest(['BE14_EMAIL_RECIPIENT_V1',providerId,recipient]),transportDigest:digest(['BE14_SMTP_TRANSPORT_V1',providerId,from,server,port,username,x.passwordEnv,x.credentialRevision])};
}
export function maskedFinanceEmail(v:string){const at=v.lastIndexOf('@');return v.slice(0,1)+'•••'+v.slice(at);}
