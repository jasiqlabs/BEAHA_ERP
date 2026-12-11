/** BE-01: retain intentional edits only when an authoritative record changes. */
export function rebaseField<T>(original:T,draft:T,current:T):T {
  return Object.is(original,draft)?current:draft;
}
export function rebaseGrants(original:readonly string[],draft:readonly string[],current:readonly string[]):string[]{
  const before=new Set(original),edited=new Set(draft),result=new Set(current);
  for(const key of before)if(!edited.has(key))result.delete(key);
  for(const key of edited)if(!before.has(key))result.add(key);
  return [...result].sort();
}
export function accessUnavailable(error:{code?:string;status?:number}|null):boolean {
  return !!error&&['ACCESS_DENIED','NOT_FOUND'].includes(error.code??'');
}
export function uncertainOtpRequest(status:number|undefined):boolean {
  return status===undefined||status===0||status>=500;
}

/** Assignment options originate only from an authorized lookup, never from the current account's role. */
export function eligibleRoleChoices<T extends {id:string}>(items:readonly T[],selected:T|undefined,value:string):T[]{
  return selected?.id===value&&!items.some(x=>x.id===selected.id)?[selected,...items]:[...items];
}
/** An empty choice means leave the current role unchanged, including after a stale-record refresh. */
export function replacementRole(draft:string,current:string):string|undefined{
  return draft&&draft!==current?draft:undefined;
}

/** A rejected stale record or membership cannot be confirmed again until a fresh review. */
export function reviewNeedsRefresh(error:{code?:string}|null):boolean{return error?.code==='STALE_RECORD'||error?.code==='STALE_MEMBERSHIP';}

/** Finance completion shares the ordinary sale request owner but requires both
 * finance lookup and payment-record access, even when customer collection is zero. */
export function financeSaleRecoveryRevoked(action:string,payload:Record<string,unknown>,actions:readonly string[]):boolean{
  return action==='sales.pos.complete'&&Object.hasOwn(payload,'financeEvidenceId')&&(!actions.includes('finance.do.lookup')||!actions.includes('sales.pos.payment_record'));
}

/** An absent selected option must never silently broaden a scoped search. */
export function unresolvedFilterSelection(selected:string,options:readonly {id:string}[]){return selected!==''&&!options.some(o=>o.id===selected);}

/** Only a session read may recover once from transport or transient server failure. */
export function sessionReadRetryable(status:number,code:string):boolean{
  return (status===0&&code==='NETWORK')||[500,502,503,504].includes(status);
}

/** A daily OTP quota may exceed an hour; never present minutes as hours. */
export function otpTimeLabel(seconds:number):string{
  const minutes=Math.floor(seconds/60),rest=seconds%60;
  if(minutes>=60)return Math.floor(minutes/60)+'h '+(minutes%60).toString().padStart(2,'0')+'m '+rest.toString().padStart(2,'0')+'s';
  return minutes.toString().padStart(2,'0')+':'+rest.toString().padStart(2,'0');
}
