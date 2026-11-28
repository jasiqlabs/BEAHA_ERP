/** Exact display/input conversion; never calculate lawful totals in Web. */
export function paise(value:string):string|null{if(!/^(0|[1-9][0-9]{0,16})(\.[0-9]{1,2})?$/.test(value))return null;const [a,b='']=value.split('.');const n=BigInt(a)*100n+BigInt(b.padEnd(2,'0'));return n<=9223372036854775807n?n.toString():null;}
export function rupees(value:string){const n=BigInt(value);return (n/100n).toString()+'.'+(n%100n).toString().padStart(2,'0');}
/** Exact quantity preview only; server remains the conversion authority. */
export function convertedQuantity(qty:string,numerator:string,denominator:string):string|null{
 if(!/^(0|[1-9][0-9]{0,11})(\.[0-9]{1,6})?$/.test(qty)||!(/^[1-9][0-9]*$/).test(numerator)||!(/^[1-9][0-9]*$/).test(denominator))return null;
 const [w,f='']=qty.split('.'),n=(BigInt(w)*1000000n+BigInt(f.padEnd(6,'0')))*BigInt(numerator),d=BigInt(denominator);
 if(n<=0n||n%d!==0n)return null;
 const base=n/d;return (base/1000000n).toString()+((base%1000000n)?'.'+(base%1000000n).toString().padStart(6,'0').replace(/0+$/,''):'');
}
export function remainingSerials(qty:string|null,count:number):string|null{
 return qty!==null&&/^\d+$/.test(qty)&&Number.isSafeInteger(count)&&count>=0&&BigInt(qty)>BigInt(count)?(BigInt(qty)-BigInt(count)).toString():null;
}
