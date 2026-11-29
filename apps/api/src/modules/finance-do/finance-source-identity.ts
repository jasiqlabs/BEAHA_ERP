/** Exact, finite source-identity rules; no customer name/fuzzy matching. A
 * missing identity mode is a configuration failure, not implicit DO-only. */
export type FinanceIdentityRule={customerMobile:'MATCH_INDIAN_MOBILE'|'NOT_PRESENT';deviceIMEI:'MATCH_SINGLE_DEVICE_IMEI'|'NOT_PRESENT'};
export type FinanceIdentityFacts={customerMobile:string|null;serializedDevices:readonly (readonly string[])[]};
const unavailable=()=>new Error('The finance document identity could not be verified.');
export function parseFinanceIdentityRule(raw:unknown):FinanceIdentityRule{
 if(!raw||typeof raw!=='object'||Array.isArray(raw)||![Object.prototype,null].includes(Object.getPrototypeOf(raw)))throw unavailable();
 const x=raw as Record<string,unknown>;if(Object.keys(x).length!==2||!Object.hasOwn(x,'customerMobile')||!Object.hasOwn(x,'deviceIMEI')||x.customerMobile!=='MATCH_INDIAN_MOBILE'&&x.customerMobile!=='NOT_PRESENT'||x.deviceIMEI!=='MATCH_SINGLE_DEVICE_IMEI'&&x.deviceIMEI!=='NOT_PRESENT')throw unavailable();
 return {customerMobile:x.customerMobile,deviceIMEI:x.deviceIMEI};
}
export function financeIdentityMappingMatches(raw:unknown,labels:Readonly<Record<string,string>>){
 try{const r=parseFinanceIdentityRule(raw);return (r.customerMobile!=='NOT_PRESENT')===Object.hasOwn(labels,'customerMobile')&&(r.deviceIMEI!=='NOT_PRESENT')===Object.hasOwn(labels,'deviceIMEI');}catch{return false;}
}
function mobile(raw:unknown){if(typeof raw!=='string'||!(/^(?:\+91)?[0-9]{10}$/).test(raw))return null;return raw.length===10?'+91'+raw:raw;}
function imei(raw:unknown):raw is string{return typeof raw==='string'&&/^[0-9]{15}$/.test(raw);}
/** Protected quote facts, never values supplied by a cashier. Do not return
 * or persist these raw identity values as part of public finance evidence. */
export function verifyFinanceSourceIdentity(rule:unknown,facts:FinanceIdentityFacts,fields:{customerMobile:string|null;deviceIMEI:string|null}):boolean{
 try{
  const r=parseFinanceIdentityRule(rule);
  if(r.customerMobile==='NOT_PRESENT'){if(fields.customerMobile!==null)return false;}
  else {const expected=mobile(facts.customerMobile),actual=mobile(fields.customerMobile);if(!expected||!actual||expected!==actual)return false;}
  if(r.deviceIMEI==='NOT_PRESENT'){if(fields.deviceIMEI!==null)return false;}
  else {if(!imei(fields.deviceIMEI)||!Array.isArray(facts.serializedDevices)||facts.serializedDevices.length!==1)return false;const device=facts.serializedDevices[0];if(!Array.isArray(device)||device.length<1||device.length>4||!device.every(imei)||new Set(device).size!==device.length||!device.includes(fields.deviceIMEI))return false;}
  return true;
 }catch{return false;}
}
