import {createHash} from 'node:crypto';
import {FINANCE_FIELDS,FINANCE_SOURCE_FIELDS,normalizeFinanceDo,rawAmount} from './finance-format.ts';
import {parseFinanceSourceProof} from './finance-source-proof.ts';
import type {FinanceSourceProof} from './finance-source-proof.ts';
import {parseFinanceImapAccounts} from './finance-imap-transport.ts';
import type {FormatDraft} from './finance-format.ts';
import type {SourceBinding} from './finance-source-binding.ts';
import type {LayoutRules} from './finance-layout-text.ts';
const invalid=()=>new Error('Review the representative finance document and expected values.');
export type FinanceExpectedFields=Record<typeof FINANCE_SOURCE_FIELDS[number],string|null>;
const AMOUNTS=new Set<string>(['netDisbursement','financedAmount','lenderDownPayment','collectedDownPayment','totalDownPayment','deductions']);
function record(v:unknown,keys:readonly string[]){if(!v||typeof v!=='object'||Array.isArray(v)||![Object.prototype,null].includes(Object.getPrototypeOf(v)))throw invalid();const x=v as Record<string,unknown>;if(Object.keys(x).length!==keys.length||keys.some(k=>!Object.hasOwn(x,k)))throw invalid();return x;}
export type FinanceEvidenceFields=Record<typeof FINANCE_FIELDS[number],string|null>;
function normalizeFields<K extends string>(raw:unknown,keys:readonly K[],requestedDo:unknown):Record<K,string|null>{
 const x=record(raw,keys),ref=normalizeFinanceDo(requestedDo),out={} as Record<K,string|null>;
 for(const field of keys){const value=x[field];if(value===null){if(field==='doNumber'||field==='netDisbursement')throw invalid();out[field]=null;}else out[field]=AMOUNTS.has(field)?rawAmount(value):normalizeFinanceDo(value);}
 if((out as Record<string,string|null>).doNumber!==ref)throw invalid();return out;
}
export function normalizeFinanceExpectedFields(raw:unknown,requestedDo:unknown):FinanceExpectedFields{return normalizeFields(raw,FINANCE_SOURCE_FIELDS,requestedDo);}
export function normalizeFinanceEvidenceFields(raw:unknown,requestedDo:unknown):FinanceEvidenceFields{return normalizeFields(raw,FINANCE_FIELDS,requestedDo);}
export function financeEvidenceFields(fields:FinanceExpectedFields):FinanceEvidenceFields{return Object.fromEntries(FINANCE_FIELDS.map(k=>[k,fields[k]])) as FinanceEvidenceFields;}
/** Compare all semantic fields, including explicit absence and raw decimal scale.
 * A manual sample preview cannot supply protected source proof. */
export function verifyFinanceSourceMatch(raw:unknown,providerId:string,revision:string,expected:FinanceExpectedFields):FinanceSourceProof|null{
 try{const m=record(raw,['status','providerId','configurationRevision','fields','sourceProof']);if(m.status!=='MATCHED_CANDIDATE'||m.providerId!==providerId||m.configurationRevision!==revision)return null;
 const actual=normalizeFinanceExpectedFields(m.fields,expected.doNumber);if(FINANCE_SOURCE_FIELDS.some(k=>actual[k]!==expected[k]))return null;
 return parseFinanceSourceProof(m.sourceProof);
 }catch{return null;}
}
/** Stable digest of deployment-owned account metadata only, never credentials.
 * A credential rotation under the same account may be revalidated by actual I/O;
 * changes to host, identity, folder, trust or search policy invalidate proof. */
export function financeAccountFingerprint(env:Readonly<Record<string,string|undefined>>,mailboxRef:string):string|null{
 try{const account=parseFinanceImapAccounts(env.FINANCE_IMAP_ACCOUNTS_JSON).get(mailboxRef);if(!account)return null;const secret=Object.hasOwn(env,account.secretEnv)?env[account.secretEnv]:undefined;if(typeof secret!=='string'||secret.length<1||secret.length>4096||!/^[\x20-\x7e]+$/.test(secret))return null;
 return createHash('sha256').update(JSON.stringify([mailboxRef,account.host,account.username,account.folder,account.authMode,account.authservId,account.trustedIngress,account.searchMode,account.secretEnv])).digest('hex');
 }catch{return null;}
}
export function financeConfigurationFingerprint(snapshot:{binding:SourceBinding;format:FormatDraft;layoutRules:LayoutRules}):string{
 // Mapping/rules are already validated, but input key order is immaterial.
 const {binding,format,layoutRules}=snapshot;
 const fields=FINANCE_SOURCE_FIELDS.map(k=>[k,format.labels[k]??null,layoutRules[k]?{offset:layoutRules[k]!.offset,allowIdenticalRepeat:layoutRules[k]!.allowIdenticalRepeat,valueCount:layoutRules[k]!.valueCount??null}:null]);
 return createHash('sha256').update(JSON.stringify([binding.providerId,binding.configurationRevision,binding.mailboxRef,binding.sender,binding.selection,fields])).digest('hex');
}
