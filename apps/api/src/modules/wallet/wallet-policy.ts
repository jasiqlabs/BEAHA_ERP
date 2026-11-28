/** Exact integer paise arithmetic; no floating point or implicit rounding. */
export const WALLET_MAX=9223372036854775807n;
export type WalletDirection='CREDIT'|'DEBIT';
export type WalletCalculation={status:'OK';amountMinor:string;balanceMinor:string}|{status:'INVALID_AMOUNT'|'INSUFFICIENT_BALANCE'|'OVERFLOW';message:string};
export function positiveMinor(v:unknown):v is string{return typeof v==='string'&&/^[1-9][0-9]{0,18}$/.test(v)&&BigInt(v)<=WALLET_MAX;}
export function calculateWallet(balance:unknown,amount:unknown,direction:WalletDirection):WalletCalculation{
 if(typeof balance!=='string'||!/^(0|[1-9][0-9]{0,18})$/.test(balance)||BigInt(balance)>WALLET_MAX||!positiveMinor(amount)||direction!=='CREDIT'&&direction!=='DEBIT')return {status:'INVALID_AMOUNT',message:'Enter a positive valid store credit amount.'};
 const value=BigInt(balance)+(direction==='CREDIT'?BigInt(amount):-BigInt(amount));
 if(value<0n)return {status:'INSUFFICIENT_BALANCE',message:'Available store credit is insufficient. Review payment.'};
 if(value>WALLET_MAX)return {status:'OVERFLOW',message:'The resulting store credit exceeds the supported amount. Enter a smaller amount.'};
 return {status:'OK',amountMinor:amount,balanceMinor:value.toString()};
}
