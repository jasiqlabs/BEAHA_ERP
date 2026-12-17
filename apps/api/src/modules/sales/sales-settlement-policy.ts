import {settlementBalance,reviewLaterPayment,SettlementMoneyError} from '../../platform/settlement-money.ts';

export type LaterSalePayment = Readonly<{requestKey:string;amountMinor:string;mode:'CASH'|'UPI'|'CARD';reference?:string;remarks?:string}>;
export type SaleIssueAllocation = Readonly<{ordinal:number;mode:unknown;amountMinor:unknown;receiptDisplay:unknown}>;
export type SaleIssueFacts = Readonly<{payableMinor:string;paidMinor:string;expectedFinanceMinor:string;allocations:readonly SaleIssueAllocation[]}>;
export class SaleSettlementInputError extends Error {
 readonly field:string;
 constructor(field:string,message:string){super(message);this.name='SaleSettlementInputError';this.field=field;}
}
function invalid(field:string,message:string):never{throw new SaleSettlementInputError(field,message);}
function reviewRequired():never{throw new SettlementMoneyError('INCONSISTENT_BALANCE','This invoice payment history requires review before recording a payment.');}
const MAX=9223372036854775807n;
function positive(value:unknown):value is string{return typeof value==='string'&&/^[1-9][0-9]{0,18}$/.test(value)&&value===value.trim()&&BigInt(value)<=MAX;}
function text(value:unknown,field:string,max:number){
 if(typeof value!=='string'||/[\u0000-\u001f\u007f-\u009f\p{Surrogate}]/u.test(value))return invalid(field,'Enter valid details.');
 const result=value.trim();if(!result||[...result].length>max)return invalid(field,`Enter between 1 and ${max} characters.`);return result;
}
/** Only user-entered business details and an opaque logical-attempt key are accepted. */
export function parseLaterSalePayment(raw:unknown):LaterSalePayment{
 if(!raw||typeof raw!=='object'||Array.isArray(raw))return invalid('request','Review the payment details.');
 const x=raw as Record<string,unknown>,required=['requestKey','amountMinor','mode'],optional=['reference','remarks'];
 if(required.some(k=>!Object.hasOwn(x,k))||Object.keys(x).some(k=>!required.includes(k)&&!optional.includes(k)))return invalid('request','Review the payment details.');
 const {requestKey,amountMinor,mode}=x;
 if(typeof requestKey!=='string'||requestKey!==requestKey.trim()||!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestKey))return invalid('request','Refresh the payment form and try again.');
 if(!positive(amountMinor))return invalid('amountMinor','Enter a valid payment amount greater than zero.');
 if(mode!=='CASH'&&mode!=='UPI'&&mode!=='CARD')return invalid('mode','Choose an available payment method.');
 return {requestKey:requestKey.toLowerCase(),amountMinor,mode,...(x.reference===undefined?{}:{reference:text(x.reference,'reference',120)}),...(x.remarks===undefined?{}:{remarks:text(x.remarks,'remarks',500)})};
}
/** Reconcile original immutable issue rows before using them as financial facts.
 * Expected lender allocation is not a receipt. Wallet is not external collection. */
export function reconcileSaleIssue(issue:SaleIssueFacts){
 const balance=settlementBalance({issuePayableMinor:issue.payableMinor,issuePaidMinor:issue.paidMinor,expectedFinanceMinor:issue.expectedFinanceMinor,laterNetMinor:'0'});
 if(!Array.isArray(issue.allocations)||issue.allocations.length>20)return reviewRequired();
 let paid=0n,external=0n,wallet=0n,walletCount=0;const displays=new Set<string>();
 for(const [index,row] of issue.allocations.entries()){
  if(!row||row.ordinal!==index+1||!positive(row.amountMinor)||typeof row.receiptDisplay!=='string'||!row.receiptDisplay.trim()||[...row.receiptDisplay].length>120||displays.has(row.receiptDisplay))return reviewRequired();
  if(row.mode!=='CASH'&&row.mode!=='UPI'&&row.mode!=='CARD'&&row.mode!=='WALLET')return reviewRequired();
  const amount=BigInt(row.amountMinor);paid+=amount;displays.add(row.receiptDisplay);
  if(row.mode==='WALLET'){wallet+=amount;walletCount++;}else external+=amount;
 }
 if(paid!==BigInt(balance.issuePaidMinor)||walletCount>1)return reviewRequired();
 return {balance,issueExternalMinor:String(external),issueWalletMinor:String(wallet),receiptDisplays:[...displays]};
}
/** Private ordinary-sale preparation only. Missing return history or later-event
 * facts must never be interpreted as zero; finance/return combinations stay gated.
 * A verified mode/document policy and the owning transaction are still required. */
export function reviewOrdinarySalePayment(issue:SaleIssueFacts,history:Readonly<{hasCommittedReturn:boolean;laterNetMinor:string}>|undefined,raw:unknown){
 const payment=parseLaterSalePayment(raw),original=reconcileSaleIssue(issue);
 if(!history||history.hasCommittedReturn!==false||original.balance.expectedFinanceMinor!=='0')return reviewRequired();
 const review=reviewLaterPayment({...original.balance,laterNetMinor:history.laterNetMinor},payment.amountMinor);
 return {payment,original,...review};
}
