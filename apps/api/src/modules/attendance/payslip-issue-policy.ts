/** Pure issuance guard; amounts and eligibility come only from the fresh server review. */
export type IssueDecision='READY'|'REVIEW_BLOCKED'|'STALE_REVIEW'|'COMPANY_REQUIRED';
export function issueDecision(view:{calculation:{state:string};reviewFingerprint:string|null;companyName:string|null;eligibleFrom:string|null;eligibleTo:string|null;policyVersion:string},salaryProfileVersion:string|null,submitted:string):IssueDecision{
 if(view.calculation.state!=='READY'||!view.reviewFingerprint||!view.eligibleFrom||!view.eligibleTo||!salaryProfileVersion||view.policyVersion==='0')return 'REVIEW_BLOCKED';
 if(view.reviewFingerprint!==submitted)return 'STALE_REVIEW';
 if(!view.companyName?.trim())return 'COMPANY_REQUIRED';
 return 'READY';
}
