/** Purchase financial validation; amounts originate only from the verified owner strategy.
 * No statutory calculation, assumed rate, retail rounding or caller-supplied quote. */
export class PurchaseQuoteError extends Error{}
export type VerifiedLine={lineRef:string;classification:'GST'|'LAWFUL_NON_GST';policyRef:string;policyVersion:string;taxableMinor:string;taxMinor:string;payableMinor:string;components:readonly {label:string;amountMinor:string}[]};
export type VerifiedPurchasePolicy={state:'VERIFIED';scope:'REGISTRATION'|'LOCATION';policySnapshot:Readonly<Record<string,unknown>>;lines:readonly VerifiedLine[]};
export type PurchasePolicyResult=VerifiedPurchasePolicy|{state:'CONFIG_REQUIRED';message:string};
const max=9223372036854775807n;
function money(v:string){if(typeof v!=='string'||!/^(0|[1-9][0-9]{0,18})$/.test(v)||BigInt(v)>max)throw new PurchaseQuoteError('Review the purchase amounts.');return BigInt(v);}
export function reconcileVerifiedQuote(lineRefs:readonly string[],policy:VerifiedPurchasePolicy,payments:readonly string[]){
 if(lineRefs.length<1||lineRefs.length>100||new Set(lineRefs).size!==lineRefs.length||policy.lines.length!==lineRefs.length||new Set(policy.lines.map(l=>l.lineRef)).size!==lineRefs.length||policy.lines.some((l,i)=>l.lineRef!==lineRefs[i]))throw new PurchaseQuoteError('Review the current purchase lines.');
 if((policy.scope!=='REGISTRATION'&&policy.scope!=='LOCATION')||!policy.policySnapshot||typeof policy.policySnapshot!=='object'||Array.isArray(policy.policySnapshot))throw new PurchaseQuoteError('Verified purchase policy is required.');
 let payable=0n,paid=0n,tax=0n;
 for(const l of policy.lines){
  if((l.classification!=='GST'&&l.classification!=='LAWFUL_NON_GST')||!Array.isArray(l.components)||l.components.length>16||l.components.some(c=>typeof c.label!=='string'||!c.label.trim()||c.label.length>80))throw new PurchaseQuoteError('Review the verified purchase tax components.');
  const t=money(l.taxMinor),p=money(l.payableMinor),base=money(l.taxableMinor);
  if(base+t!==p||l.components.reduce((n,c)=>n+money(c.amountMinor),0n)!==t||(l.classification==='LAWFUL_NON_GST'&&t!==0n))throw new PurchaseQuoteError('The verified purchase tax amounts do not reconcile.');
  payable+=p;tax+=t;
 }
 for(const p of payments){const v=money(p);if(v<=0n)throw new PurchaseQuoteError('Enter a positive payment amount.');paid+=v;}
 if(payable>max||tax>max||paid>max)throw new PurchaseQuoteError('The purchase total is too large.');
 if(paid>payable)throw new PurchaseQuoteError('Payment exceeds the purchase total.');
 return {payableMinor:payable.toString(),paidMinor:paid.toString(),outstandingMinor:(payable-paid).toString(),taxMinor:tax.toString()};
}
