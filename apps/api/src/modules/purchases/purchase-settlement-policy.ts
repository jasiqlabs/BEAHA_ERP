import {settlementBalance,reviewLaterPayment,SettlementMoneyError} from '../../platform/settlement-money.ts';

export type LaterPurchasePayment = Readonly<{requestKey:string;amountMinor:string;mode:'CASH'|'UPI'|'CARD';reference?:string;remarks?:string}>;
export class PurchaseSettlementInputError extends Error {
 readonly field:string;
 constructor(field:string,message:string){super(message);this.name='PurchaseSettlementInputError';this.field=field;}
}
function invalid(field:string,message:string):never{throw new PurchaseSettlementInputError(field,message);}
function reviewRequired():never{throw new SettlementMoneyError('INCONSISTENT_BALANCE','This invoice payment history requires review before recording a payment.');}
const MAX=9223372036854775807n;
function positive(value:unknown):value is string{return typeof value==='string'&&/^[1-9][0-9]{0,18}$/.test(value)&&value===value.trim()&&BigInt(value)<=MAX;}
function text(value:unknown,field:string,max:number){
 if(typeof value!=='string'||/[\u0000-\u001f\u007f-\u009f\p{Surrogate}]/u.test(value))return invalid(field,'Enter valid details.');
 const result=value.trim();if(!result||[...result].length>max)return invalid(field,`Enter between 1 and ${max} characters.`);return result;
}
/** Only user-entered business details and an opaque logical-attempt key are accepted. */
export function parseLaterPurchasePayment(raw:unknown):LaterPurchasePayment{
 if(!raw||typeof raw!=='object'||Array.isArray(raw))return invalid('request','Review the payment details.');
 const x=raw as Record<string,unknown>,required=['requestKey','amountMinor','mode'],optional=['reference','remarks'];
 if(required.some(k=>!Object.hasOwn(x,k))||Object.keys(x).some(k=>!required.includes(k)&&!optional.includes(k)))return invalid('request','Review the payment details.');
 const {requestKey,amountMinor,mode}=x;
 if(typeof requestKey!=='string'||requestKey!==requestKey.trim()||!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestKey))return invalid('request','Refresh the payment form and try again.');
 if(!positive(amountMinor))return invalid('amountMinor','Enter a valid payment amount greater than zero.');
 if(mode!=='CASH'&&mode!=='UPI'&&mode!=='CARD')return invalid('mode','Choose an available payment method.');
 return {requestKey:requestKey.toLowerCase(),amountMinor,mode,...(x.reference===undefined?{}:{reference:text(x.reference,'reference',120)}),...(x.remarks===undefined?{}:{remarks:text(x.remarks,'remarks',500)})};
}

export type PurchaseIssueFacts=Readonly<{payableMinor:string;paidMinor:string;recordedPaymentMinor:string;paymentCount:string;maxOrdinal:string}>;
/** The original free-text payment labels are historical facts; do not classify
 * them as verified new modes or reinterpret them as a new cash collection. */
export function reconcilePurchaseIssue(issue:PurchaseIssueFacts){
 const balance=settlementBalance({issuePayableMinor:issue.payableMinor,issuePaidMinor:issue.paidMinor,expectedFinanceMinor:'0',laterNetMinor:'0'});
 const integer=(v:unknown)=>typeof v==='string'&&/^(0|[1-9][0-9]{0,18})$/.test(v)&&v===v.trim()&&BigInt(v)<=MAX;
 if(!integer(issue.recordedPaymentMinor)||!integer(issue.paymentCount)||!integer(issue.maxOrdinal)||issue.recordedPaymentMinor!==balance.issuePaidMinor||issue.paymentCount!==issue.maxOrdinal)return reviewRequired();
 return balance;
}
export function reviewOrdinaryPurchasePayment(issue:PurchaseIssueFacts,history:Readonly<{hasCommittedReturn:boolean;laterNetMinor:string}>|undefined,raw:unknown){
 const payment=parseLaterPurchasePayment(raw),original=reconcilePurchaseIssue(issue);
 if(!history||history.hasCommittedReturn!==false)return reviewRequired();
 return {payment,original,...reviewLaterPayment({...original,laterNetMinor:history.laterNetMinor},payment.amountMinor)};
}
