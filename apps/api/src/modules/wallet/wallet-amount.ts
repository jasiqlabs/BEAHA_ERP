/** Exact paise arithmetic, no float conversion. */
export const WALLET_MAX=9223372036854775807n;
export class WalletAmountError extends Error{readonly kind:'INVALID_AMOUNT'|'OVERFLOW'|'INSUFFICIENT_BALANCE';constructor(kind:WalletAmountError['kind']){super(kind==='INSUFFICIENT_BALANCE'?'Available store credit is insufficient; review payment.':'Enter a valid positive INR amount within the available limit.');this.kind=kind;}}
export function positiveMinor(value:unknown):string{
 if(typeof value!=='string'||!/^[1-9][0-9]{0,18}$/.test(value)||BigInt(value)>WALLET_MAX)throw new WalletAmountError('INVALID_AMOUNT');return value;
}
export function nextBalance(current:string,amount:unknown,kind:'CREDIT'|'DEBIT'){
 const n=BigInt(positiveMinor(amount));if(!/^(0|[1-9][0-9]{0,18})$/.test(current)||BigInt(current)>WALLET_MAX)throw new WalletAmountError('OVERFLOW');
 const next=BigInt(current)+(kind==='CREDIT'?n:-n);
 if(next<0n)throw new WalletAmountError('INSUFFICIENT_BALANCE');if(next>WALLET_MAX)throw new WalletAmountError('OVERFLOW');return next.toString();
}
