export type FinanceSourceSetup={mailboxRef:string;sender:string;selection:'SINGLE_LEAF'|'PDF_WITH_OPTIONAL_TEXT_BODY'};
const invalid=()=>new Error('Enter a valid mailbox name, sender email and document selection.');
export function parseFinanceSourceSetup(raw:unknown):FinanceSourceSetup{
 if(!raw||typeof raw!=='object'||Array.isArray(raw)||![Object.prototype,null].includes(Object.getPrototypeOf(raw)))throw invalid();
 const x=raw as Record<string,unknown>;
 if(Object.keys(x).length!==3||!['mailboxRef','sender','selection'].every(k=>Object.hasOwn(x,k))||typeof x.mailboxRef!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(x.mailboxRef)||typeof x.sender!=='string'||x.sender.length>254||/[\p{Cc}\p{Cf}\p{Cs}\uFFFD]/u.test(x.sender)||x.selection!=='SINGLE_LEAF'&&x.selection!=='PDF_WITH_OPTIONAL_TEXT_BODY')throw invalid();
 const sender=x.sender.trim();
 if(!/^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9.-]+$/.test(sender))throw invalid();
 const [local,domain]=sender.split('@'),canonicalDomain=domain?.toLowerCase();
 if(!local||local.length>64||local.startsWith('.')||local.endsWith('.')||local.includes('..')||!canonicalDomain||canonicalDomain.length>253||!canonicalDomain.includes('.')||canonicalDomain.split('.').some(label=>!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label)))throw invalid();
 return {mailboxRef:x.mailboxRef,sender:local+'@'+canonicalDomain,selection:x.selection};
}
export function parseFinanceSourceProjection(configured:unknown,raw:unknown,canManage:boolean){
 if(typeof configured!=='boolean')throw invalid();
 const sourceSetup=raw===null?null:parseFinanceSourceSetup(raw);
 if(!configured&&sourceSetup!==null||configured&&canManage&&sourceSetup===null)throw invalid();
 return {sourceConfigured:configured,sourceSetup};
}
