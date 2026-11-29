import {normalizeFinanceSender} from './finance-format.ts';
import type {FinanceMimeSelection} from './finance-mime-document.ts';
/** Unverified admin metadata only. Account credentials and verified bindings
 * are never part of this DTO. */
export type FinanceSourceDraft={mailboxRef:string;sender:string;selection:FinanceMimeSelection};
const invalid=()=>new Error('Enter a valid mailbox name, sender email and document selection.');
export function parseFinanceSourceDraft(raw:unknown):FinanceSourceDraft{
 if(!raw||typeof raw!=='object'||Array.isArray(raw)||![Object.prototype,null].includes(Object.getPrototypeOf(raw)))throw invalid();
 const x=raw as Record<string,unknown>;
 if(Object.keys(x).length!==3||!['mailboxRef','sender','selection'].every(k=>Object.hasOwn(x,k))||typeof x.mailboxRef!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(x.mailboxRef)||x.selection!=='SINGLE_LEAF'&&x.selection!=='PDF_WITH_OPTIONAL_TEXT_BODY')throw invalid();
 let sender:string;try{sender=normalizeFinanceSender(x.sender);}catch{throw invalid();}
 const [local,domain]=sender.split('@');
 if(!local||local.length>64||local.startsWith('.')||local.endsWith('.')||local.includes('..')||!domain||domain.length>253||!domain.includes('.')||domain.split('.').some(label=>!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label)))throw invalid();
 return {mailboxRef:x.mailboxRef,sender,selection:x.selection};
}
