export const reviewFields=['doNumber','netDisbursement','financedAmount','lenderDownPayment','collectedDownPayment','totalDownPayment','deductions','applicationReference','loanReference','validityText','issueDate','customerMobile','deviceIMEI'] as const;
export type ReviewField=typeof reviewFields[number];
export type ReviewValues=Partial<Record<ReviewField,string>>;
const setupStates=['CONFIG_REQUIRED','REVIEW_REQUIRED','REVIEW_STALE','POLICY_REQUIRED','READY_TO_ENABLE'] as const;
const failureStates=['CONFIG_REQUIRED','LOOKUP_UNAVAILABLE','NO_MATCH','AMBIGUOUS','UNSUPPORTED_FORMAT','SAMPLE_MISMATCH','UNKNOWN'] as const;
const invalid=()=>new Error('Review the exact expected DO details.');
const bad=()=>new Error('The source review response could not be confirmed.');
const exact=(v:unknown,keys:readonly string[])=>!!v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
export function reviewInput(values:ReviewValues,mapping:Partial<Record<ReviewField,string>>,acknowledged:boolean){
 if(!acknowledged||!mapping.doNumber||!mapping.netDisbursement)throw invalid();
 const expectedFields={} as Record<ReviewField,string|null>;
 for(const [i,key] of reviewFields.entries()){
  const raw=values[key]??'';if(typeof raw!=='string'||raw.length>256||/[\p{Cc}\p{Cf}\p{Cs}\uFFFD]/u.test(raw))throw invalid();
  const value=raw.trim();if(!mapping[key]&&value)throw invalid();
  if(!value){if(i<2)throw invalid();expectedFields[key]=null;continue;}
  if(i>=1&&i<=6&&!/^(0|[1-9][0-9]{0,14})(?:\.[0-9]{1,6})?$/.test(value))throw invalid();
  expectedFields[key]=value;
 }
 return {requestedDo:expectedFields.doNumber!,expectedFields};
}
export function parseReviewStatus(v:unknown,version:string){
 if(!exact(v,['state','version']))throw bad();const x=v as Record<string,unknown>,state=setupStates.find(k=>k===x.state);
 if(!state||x.version!==version)throw bad();return {state,version};
}
export function parseReviewOutcome(v:unknown,version:string){
 if(!v||typeof v!=='object'||!('state'in v))throw bad();
 if(v.state==='SOURCE_REVIEW_RECORDED'){if(!exact(v,['state','version'])||(v as Record<string,unknown>).version!==version)throw bad();return {state:'SOURCE_REVIEW_RECORDED' as const,version};}
 const state=failureStates.find(k=>k===v.state);if(!state||!exact(v,['state']))throw bad();return {state};
}
