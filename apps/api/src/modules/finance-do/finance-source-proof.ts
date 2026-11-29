import {createHash} from 'node:crypto';
import type {FinanceMimeDocument} from './finance-mime-document.ts';
/** Protected provenance, never a public finance response or proof of payment. */
export type FinanceSourceProof={messageRef:string;sourceRevision:string;documentDigest:string};
const invalid=()=>new Error('Finance source evidence is unavailable.');
function opaque(v:unknown):v is string{return typeof v==='string'&&v.length>0&&v.length<=512&&!/[\s\p{Cc}\p{Cf}\p{Cs}]/u.test(v);}
export function parseFinanceSourceProof(raw:unknown):FinanceSourceProof{
 if(!raw||typeof raw!=='object'||Array.isArray(raw)||![Object.prototype,null].includes(Object.getPrototypeOf(raw)))throw invalid();
 const x=raw as Record<string,unknown>;if(Object.keys(x).length!==3||!['messageRef','sourceRevision','documentDigest'].every(k=>Object.hasOwn(x,k))||!opaque(x.messageRef)||!opaque(x.sourceRevision)||typeof x.documentDigest!=='string'||!/^[0-9a-f]{64}$/.test(x.documentDigest))throw invalid();
 return {messageRef:x.messageRef,sourceRevision:x.sourceRevision,documentDigest:x.documentDigest};
}
export function financeDocumentDigest(document:FinanceMimeDocument):string{
 if(document.kind==='PDF'&&!Buffer.isBuffer(document.content)||document.kind==='LAYOUT_TEXT'&&typeof document.content!=='string'||!['PDF','LAYOUT_TEXT'].includes(document.kind))throw invalid();
 return createHash('sha256').update(document.kind+'\0').update(document.content).digest('hex');
}
export function createFinanceSourceProof(messageRef:string,sourceRevision:string,document:FinanceMimeDocument):FinanceSourceProof{
 return parseFinanceSourceProof({messageRef,sourceRevision,documentDigest:financeDocumentDigest(document)});
}
