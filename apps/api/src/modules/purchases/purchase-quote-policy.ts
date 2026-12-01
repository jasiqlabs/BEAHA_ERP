/** Purchase financial validation; amounts originate only from the verified owner strategy.
 * No statutory calculation, assumed rate, retail rounding or caller-supplied quote. */
export class PurchaseQuoteError extends Error{}
export type VerifiedLine={lineRef:string;classification:'GST'|'LAWFUL_NON_GST';policyRef:string;policyVersion:string;purchaseRuleRef?:string;taxableMinor:string;taxMinor:string;payableMinor:string;components:readonly {label:string;amountMinor:string}[]};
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

/** Finite purchase arithmetic candidates. Unlike the retail calculator these
 * never round the final bill to a rupee. The owner must separately verify
 * the purchase basis, discount treatment, line/component rounding and supply
 * classification; no policy is selected here or accepted from HTTP.
 * Only taxable-value-reducing discounts are supported by this envelope
 * (taxable + tax = payable); other treatments require an approved extension. */
export type PurchaseRounding='COMPONENT_HALF_UP'|'TOTAL_HALF_UP_CGST_FIRST'|'TOTAL_HALF_UP_SGST_FIRST';
export type PurchaseLineTax={classification:'GST';supply:'INTRA_STATE'|'INTER_STATE';rateBps:number;cgstBps:number;sgstBps:number;igstBps:number}|{classification:'LAWFUL_NON_GST'};
export type PurchaseArithmeticInput={lineRef:string;qty:string;unitCostMinor:string;discountMinor:string;policyRef:string;policyVersion:string;tax:PurchaseLineTax};
export type PurchaseArithmeticStrategy={basis:'INCLUSIVE'|'EXCLUSIVE';discountTreatment:'REDUCES_TAXABLE_VALUE';grossRounding:'HALF_UP_PAISE'|'EXACT_PAISE';taxRounding:PurchaseRounding};
const scale=1000000n;
function arithmeticFail():never{throw new PurchaseQuoteError('Review the verified purchase calculation and invoice amounts.');}
function halfUp(n:bigint,d:bigint){return (2n*n+d)/(2n*d);}
function exactQty(v:string){if(typeof v!=='string'||!/^(0|[1-9][0-9]{0,11})(?:\.[0-9]{1,6})?$/.test(v))return arithmeticFail();const [whole,fraction='']=v.split('.');const n=BigInt(whole!)*scale+BigInt(fraction.padEnd(6,'0'));if(n<=0n)return arithmeticFail();return n;}
function bps(v:number){return Number.isInteger(v)&&v>=0&&v<=10000;}
export function calculatePurchaseLine(line:PurchaseArithmeticInput,strategy:PurchaseArithmeticStrategy):VerifiedLine{
 if(!strategy||!['INCLUSIVE','EXCLUSIVE'].includes(strategy.basis)||strategy.discountTreatment!=='REDUCES_TAXABLE_VALUE'||!['HALF_UP_PAISE','EXACT_PAISE'].includes(strategy.grossRounding)||!['COMPONENT_HALF_UP','TOTAL_HALF_UP_CGST_FIRST','TOTAL_HALF_UP_SGST_FIRST'].includes(strategy.taxRounding)||!line.lineRef||!line.policyRef||!/^[1-9][0-9]{0,18}$/.test(line.policyVersion)||BigInt(line.policyVersion)>max)return arithmeticFail();
 const product=exactQty(line.qty)*money(line.unitCostMinor),discount=money(line.discountMinor);
 if(discount*scale>product||strategy.grossRounding==='EXACT_PAISE'&&product%scale!==0n)return arithmeticFail();
 const gross=halfUp(product,scale),net=gross-discount;
 if(gross>max||net<0n)return arithmeticFail();
 const t=line.tax;let c=0n,s=0n,i=0n;
 if(t.classification==='GST'){
  const rates=[t.cgstBps,t.sgstBps,t.igstBps];
  if(!bps(t.rateBps)||!rates.every(bps)||rates.reduce((sum,r)=>sum+r,0)!==t.rateBps||!(t.supply==='INTRA_STATE'&&t.cgstBps===t.sgstBps&&t.igstBps===0||t.supply==='INTER_STATE'&&t.cgstBps===0&&t.sgstBps===0&&t.igstBps===t.rateBps))return arithmeticFail();
  const divisor=BigInt(10000+(strategy.basis==='INCLUSIVE'?t.rateBps:0));
  const numerators=rates.map(r=>net*BigInt(r));
  let amounts:bigint[];
  if(strategy.taxRounding==='COMPONENT_HALF_UP')amounts=numerators.map(n=>halfUp(n,divisor));
  else {
   amounts=numerators.map(n=>n/divisor);
   const priority=strategy.taxRounding==='TOTAL_HALF_UP_CGST_FIRST'?[0,1,2]:[1,0,2];
   const ordered=[0,1,2].sort((a,b)=>{const ar=numerators[a]!%divisor,br=numerators[b]!%divisor;return ar===br?priority.indexOf(a)-priority.indexOf(b):ar>br?-1:1;});
   const left=halfUp(numerators.reduce((sum,n)=>sum+n,0n),divisor)-amounts.reduce((sum,n)=>sum+n,0n);
   if(left<0n||left>3n)return arithmeticFail();
   for(let k=0;k<Number(left);k++){const index=ordered[k]!;amounts[index]=amounts[index]!+1n;}
  }
  [c,s,i]=amounts as [bigint,bigint,bigint];
 }else if(t.classification!=='LAWFUL_NON_GST')return arithmeticFail();
 const tax=c+s+i,base=strategy.basis==='INCLUSIVE'?net-tax:net,payable=base+tax;
 if(base<0n||tax>max||payable>max)return arithmeticFail();
 const components=t.classification==='GST'?(t.supply==='INTRA_STATE'?[{label:'CGST',amountMinor:String(c)},{label:'SGST',amountMinor:String(s)}]:[{label:'IGST',amountMinor:String(i)}]):[];
 return {lineRef:line.lineRef,classification:t.classification,policyRef:line.policyRef,policyVersion:line.policyVersion,taxableMinor:String(base),taxMinor:String(tax),payableMinor:String(payable),components};
}
