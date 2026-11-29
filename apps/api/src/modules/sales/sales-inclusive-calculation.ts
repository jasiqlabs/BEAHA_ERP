import {reconcileSaleMoney,SalesMoneyError,inclusiveTaxFraction} from './sales-money-reconcile.ts';
import type {RupeeTie,VerifiedMoneyLine} from './sales-money-reconcile.ts';
/** Finite arithmetic candidates for an explicitly verified inclusive retail policy.
 * No jurisdiction, rate, discount eligibility, or policy activation is selected here.
 * The protected owner must choose all inputs; never deserialize these from POS. */
export type InclusiveRetailPolicy={discountTreatment:'REDUCES_TAXABLE_VALUE'|'NON_REDUCING_POST_TAX';paiseTie:RupeeTie;componentTie:'CGST_FIRST'|'SGST_FIRST';rupeeTie:RupeeTie};
export type InclusiveTaxInput={classification:'GST';supply:'INTRA_STATE'|'INTER_STATE';totalBps:number;cgstBps:number;sgstBps:number;igstBps:number}|{classification:'LAWFUL_NON_GST'};
export type InclusiveRetailLine={lineKey:string;grossMinor:string;itemDiscountMinor:string;billDiscountMinor:string;tax:InclusiveTaxInput};
const MAX=9223372036854775807n;
const fail=():never=>{throw new SalesMoneyError('Review the verified inclusive retail billing policy and amounts.');};
function money(v:string){if(typeof v!=='string'||!/^(0|[1-9][0-9]{0,18})$/.test(v)||BigInt(v)>MAX)return fail();return BigInt(v);}
function nearest(n:bigint,d:bigint,tie:RupeeTie){const q=n/d,r=n%d;return q+(2n*r>d||2n*r===d&&tie==='UP'?1n:0n);}
function bps(n:number){return Number.isInteger(n)&&n>=0&&n<=10000;}
export type RetailMoneyLine=InclusiveRetailLine & {basis:'INCLUSIVE'|'EXCLUSIVE'};
export function calculateRetailBill(lines:readonly RetailMoneyLine[],policy:InclusiveRetailPolicy){
 if(!policy||!['REDUCES_TAXABLE_VALUE','NON_REDUCING_POST_TAX'].includes(policy.discountTreatment)||!['UP','DOWN'].includes(policy.paiseTie)||!['UP','DOWN'].includes(policy.rupeeTie)||!['CGST_FIRST','SGST_FIRST'].includes(policy.componentTie)||!Array.isArray(lines)||lines.length<1||lines.length>100)return fail();
 const moneyLines:VerifiedMoneyLine[]=lines.map(l=>{
  const gross=money(l.grossMinor),discount=money(l.itemDiscountMinor)+money(l.billDiscountMinor);
  if(discount>gross||!l.tax||l.basis!=='INCLUSIVE'&&l.basis!=='EXCLUSIVE')return fail();
  const net=gross-discount;
  const post=l.tax.classification==='GST'&&policy.discountTreatment==='NON_REDUCING_POST_TAX'?discount:0n;
  const consideration=net+post;
  let c=0n,s=0n,i=0n;
  if(l.tax.classification==='GST'){
   const t=l.tax,rates=[t.cgstBps,t.sgstBps,t.igstBps];
   if(!bps(t.totalBps)||!rates.every(bps)||rates.reduce((a,b)=>a+b,0)!==t.totalBps)return fail();
   if(t.supply==='INTRA_STATE'){if(t.igstBps!==0||t.cgstBps!==t.sgstBps)return fail();}
   else if(t.supply==='INTER_STATE'){if(t.cgstBps!==0||t.sgstBps!==0||t.igstBps!==t.totalBps)return fail();}
   else return fail();
   const fraction=(r:number)=>l.basis==='INCLUSIVE'?inclusiveTaxFraction(String(consideration),r,t.totalBps):{numerator:consideration*BigInt(r),denominator:10000n};
   const total=fraction(t.totalBps),rounded=nearest(total.numerator,total.denominator,policy.paiseTie);
   const parts=rates.map((r,k)=>{const f=fraction(r);return {k,amount:f.numerator/f.denominator,remainder:f.numerator%f.denominator};});
   const priority=policy.componentTie==='CGST_FIRST'?[0,1,2]:[1,0,2];
   const sorted=[...parts].sort((a,b)=>a.remainder===b.remainder?priority.indexOf(a.k)-priority.indexOf(b.k):a.remainder>b.remainder?-1:1);
   const remaining=rounded-parts.reduce((n,p)=>n+p.amount,0n);
   if(remaining<0n||remaining>BigInt(parts.length))return fail();
   for(let k=0;k<Number(remaining);k++)sorted[k]!.amount++;
   [c,s,i]=parts.map(p=>p.amount) as [bigint,bigint,bigint];
  }else if(l.tax.classification!=='LAWFUL_NON_GST')return fail();
  return {lineKey:l.lineKey,classification:l.tax.classification,basis:l.basis,grossMinor:String(gross),itemDiscountMinor:l.itemDiscountMinor,billDiscountMinor:l.billDiscountMinor,postTaxDiscountMinor:String(post),taxableMinor:String(l.basis==='INCLUSIVE'?consideration-c-s-i:consideration),cgstMinor:String(c),sgstMinor:String(s),igstMinor:String(i),linePayableMinor:String(l.basis==='INCLUSIVE'?net:net+c+s+i)};
 });
 const total=moneyLines.reduce((n,l)=>n+BigInt(l.linePayableMinor),0n);
 const payable=nearest(total,100n,policy.rupeeTie)*100n;
 const totals=reconcileSaleMoney(moneyLines,policy.rupeeTie,String(payable));
 return {money:moneyLines,tie:policy.rupeeTie,payableMinor:totals.payableMinor,totals};
}

/** Existing confirmed retail convention; exclusive requires explicit owner basis. */
export function calculateInclusiveRetail(lines:readonly InclusiveRetailLine[],policy:InclusiveRetailPolicy){if(!Array.isArray(lines))return fail();return calculateRetailBill(lines.map(l=>({...l,basis:'INCLUSIVE' as const})),policy);}
