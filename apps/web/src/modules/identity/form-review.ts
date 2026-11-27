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
  return !!error&&['ACCESS_DENIED','NOT_FOUND','GRANT_EXCEEDS_ACCESS'].includes(error.code??'');
}
export function uncertainOtpRequest(status:number|undefined):boolean {
  return status===undefined||status===0||status>=500;
}
