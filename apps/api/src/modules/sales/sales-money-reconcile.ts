/** Reconcile server-owned verified calculation output; never select a tax strategy.
 * No rate, jurisdiction, eligibility, discount treatment or tie policy is inferred. */
export type VerifiedMoneyLine={lineKey:string;classification:'GST'|'LAWFUL_NON_GST';basis:'INCLUSIVE'|'EXCLUSIVE';grossMinor:string;itemDiscountMinor:string;billDiscountMinor:string;postTaxDiscountMinor:string;taxableMinor:string;cgstMinor:string;sgstMinor:string;igstMinor:string;linePayableMinor:string};
export type RupeeTie='UP'|'DOWN';
const MAX=9223372036854775807n;
export class SalesMoneyError extends Error{}
function reject(message:string):never{throw new SalesMoneyError(message);}
function money(v:string){if(typeof v!=='string'||!/^(0|[1-9][0-9]{0,18})$/.test(v)||BigInt(v)>MAX)return reject('Review the verified billing amounts.');return BigInt(v);}
function bounded(v:bigint){if(v<0n||v>MAX)return reject('The bill amount is outside the supported range.');return v;}
/** Exact rational Rule 35 input/output, not a rounded component or approved rate.
 * Caller must supply the already verified inclusive value and applicable rates. */
export function inclusiveTaxFraction(valueMinor:string,componentBps:number,totalBps:number){
 if(!Number.isInteger(componentBps)||!Number.isInteger(totalBps)||componentBps<0||totalBps<componentBps||totalBps>10000)return reject('Review the verified tax rates.');
 return {numerator:money(valueMinor)*BigInt(componentBps),denominator:10000n+BigInt(totalBps)};
}
/** Validate the nearest-rupee result only with an explicitly selected verified tie rule.
 * The caller cannot derive a tax policy from a successful reconciliation. */
export function reconcileSaleMoney(lines:readonly VerifiedMoneyLine[],tie:RupeeTie,expectedPayableMinor:string){
 if(tie!=='UP'&&tie!=='DOWN')return reject('Verified billing rounding policy is required.');
 if(!Array.isArray(lines)||lines.length<1||lines.length>100||new Set(lines.map(l=>l.lineKey)).size!==lines.length||lines.some(l=>typeof l.lineKey!=='string'||!l.lineKey.trim()||l.lineKey.length>120))return reject('Review the current bill items.');
 const classification=lines[0]!.classification;
 if(classification!=='GST'&&classification!=='LAWFUL_NON_GST')return reject('Verified billing classification is required.');
 let gross=0n,discount=0n,taxable=0n,cgst=0n,sgst=0n,igst=0n,preRound=0n;
 for(const l of lines){
  if(l.classification!==classification)return reject('Create separate bills for different billing classifications.');
  if(l.basis!=='INCLUSIVE'&&l.basis!=='EXCLUSIVE')return reject('Verified pricing basis is required.');
  const g=money(l.grossMinor),d=money(l.itemDiscountMinor)+money(l.billDiscountMinor),post=money(l.postTaxDiscountMinor),base=money(l.taxableMinor),c=money(l.cgstMinor),s=money(l.sgstMinor),i=money(l.igstMinor),p=money(l.linePayableMinor),tax=c+s+i;
  if(d>g||post>d||classification==='LAWFUL_NON_GST'&&tax!==0n||i>0n&&(c>0n||s>0n)||base+tax<post||base+tax-post!==p)return reject('The verified line tax and discount amounts do not reconcile.');
  if(l.basis==='INCLUSIVE'?g-d!==p:g-(d-post)!==base)return reject('The verified line price and discount amounts do not reconcile.');
  gross+=g;discount+=d;taxable+=base;cgst+=c;sgst+=s;igst+=i;preRound+=p;
 }
 const tax=cgst+sgst+igst;for(const v of [gross,discount,taxable,cgst,sgst,igst,tax,preRound])bounded(v);
 const remainder=preRound%100n,rounding=remainder<50n?-remainder:remainder>50n||tie==='UP'?100n-remainder:-remainder;
 const payable=bounded(preRound+rounding);
 if(money(expectedPayableMinor)!==payable)return reject('The verified bill rounding does not reconcile.');
 return {classification,grossMinor:String(gross),discountMinor:String(discount),taxableMinor:String(taxable),cgstMinor:String(cgst),sgstMinor:String(sgst),igstMinor:String(igst),taxMinor:String(tax),preRoundMinor:String(preRound),roundingMinor:String(rounding),payableMinor:String(payable)};
}
