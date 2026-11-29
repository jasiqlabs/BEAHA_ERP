import {parseFormatDraft,copyFormatDraft} from './finance-format.ts';
import type {FormatDraft} from './finance-format.ts';
import {normalizeFinanceLayoutRules} from './finance-layout-text.ts';
import type {LayoutRules} from './finance-layout-text.ts';
import {parseFinanceSourceDraft} from './finance-source-draft.ts';
import type {FinanceSourceDraft} from './finance-source-draft.ts';
/** Draft provider master only. Activation, trusted sender and financial
 * authority are separate protected owner contracts, never caller input. */
export type ProviderState='DRAFT'|'DISABLED'|'ENABLED'|'ARCHIVED';
export type Provider={id:string;code:string;name:string;revision:string;status:ProviderState;format:FormatDraft|null;layoutRules:LayoutRules;sourceSetup:FinanceSourceDraft|null;verifiedRevision:string|null;autoEmailEnabled:boolean};
export class FinanceProviderError extends Error{
 readonly reason:'INVALID'|'STALE'|'ARCHIVED'|'UNCONFIGURED';
 constructor(reason:'INVALID'|'STALE'|'ARCHIVED'|'UNCONFIGURED',message:string){super(message);this.reason=reason;this.name='FinanceProviderError';}
}
const MAX=9223372036854775807n;
const invalid=()=>new FinanceProviderError('INVALID','Review the finance provider details.');
function fields(v:unknown,required:readonly string[],optional:readonly string[]=[]){if(!v||typeof v!=='object'||Array.isArray(v)||![Object.prototype,null].includes(Object.getPrototypeOf(v)))throw invalid();const x=v as Record<string,unknown>;if(required.some(k=>!Object.hasOwn(x,k))||Object.keys(x).some(k=>!required.includes(k)&&!optional.includes(k)))throw invalid();return x;}
function id(v:unknown){if(typeof v!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v))throw invalid();return v.toLowerCase();}
function name(v:unknown){if(typeof v!=='string'||v.length>100||!v.trim()||/[\p{Cc}\p{Cf}\p{Cs}]/u.test(v))throw invalid();return v.trim();}
function code(v:unknown){if(typeof v!=='string'||!/^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/.test(v))throw invalid();return v;}
function version(v:unknown){if(typeof v!=='string'||!/^[1-9][0-9]{0,18}$/.test(v)||BigInt(v)>MAX)throw invalid();return v;}
function checkedVersion(p:Provider,v:unknown){if(version(v)!==version(p.revision)||BigInt(p.revision)===MAX)throw new FinanceProviderError('STALE','This provider has changed. Refresh before saving.');if(p.status==='ARCHIVED')throw new FinanceProviderError('ARCHIVED','Archived finance providers cannot be changed.');return (BigInt(p.revision)+1n).toString();}
function layout(format:FormatDraft|null,raw:unknown):LayoutRules{
 if(!format){if(raw===undefined)return {};throw invalid();}
 try{return normalizeFinanceLayoutRules(format,raw===undefined?{}:raw);}catch{throw invalid();}
}
function sourceSetup(raw:unknown):FinanceSourceDraft|null{if(raw===null)return null;try{return parseFinanceSourceDraft(raw);}catch{throw new FinanceProviderError('INVALID','Enter a valid mailbox name, sender email and document selection.');}}
export function createProviderDraft(newId:unknown,raw:unknown):Provider{
 const x=fields(raw,['code','name'],['labels','layoutRules','sourceSetup']),ref=id(newId),format=x.labels===undefined?null:parseFormatDraft({providerId:ref,labels:x.labels});
 return {id:ref,code:code(x.code),name:name(x.name),revision:'1',status:'DRAFT',format,layoutRules:layout(format,x.layoutRules),sourceSetup:x.sourceSetup===undefined?null:sourceSetup(x.sourceSetup),verifiedRevision:null,autoEmailEnabled:false};
}
export function copyProviderDraft(newId:unknown,raw:unknown,source:Provider):Provider{
 const x=fields(raw,['code','name']);if(!source.format||source.format.providerId!==source.id)throw new FinanceProviderError('UNCONFIGURED','Choose a provider with a saved field mapping.');
 const p=createProviderDraft(newId,x);if(p.id===source.id||p.code===source.code)throw invalid();const format=copyFormatDraft(source.format,p.id);return {...p,format,layoutRules:layout(format,source.layoutRules)};
}
export function editProviderDraft(current:Provider,raw:unknown):Provider{
 const x=fields(raw,['expectedVersion'],['name','labels','layoutRules','sourceSetup']);if(!Object.hasOwn(x,'name')&&!Object.hasOwn(x,'labels')&&!Object.hasOwn(x,'layoutRules')&&!Object.hasOwn(x,'sourceSetup'))throw invalid();const revision=checkedVersion(current,x.expectedVersion);
 const format=Object.hasOwn(x,'labels')?(x.labels===null?null:parseFormatDraft({providerId:current.id,labels:x.labels})):current.format;
 const layoutRules=Object.hasOwn(x,'layoutRules')?layout(format,x.layoutRules):Object.hasOwn(x,'labels')?{}:layout(format,format?current.layoutRules:undefined);
 return {...current,revision,name:x.name===undefined?current.name:name(x.name),format,layoutRules,sourceSetup:Object.hasOwn(x,'sourceSetup')?sourceSetup(x.sourceSetup):current.sourceSetup,status:'DRAFT',verifiedRevision:null,autoEmailEnabled:false};
}
/** Actual persistence must also suppress eligible unsent jobs atomically when
 * applicable. The pure transition does not claim any provider call was cancelled. */
export function changeProviderAvailability(current:Provider,raw:unknown):Provider{
 const x=fields(raw,['expectedVersion','command']);if(x.command!=='DISABLE'&&x.command!=='ARCHIVE')throw invalid();const revision=checkedVersion(current,x.expectedVersion);
 return {...current,revision,status:x.command==='ARCHIVE'?'ARCHIVED':'DISABLED',verifiedRevision:null,autoEmailEnabled:false};
}
