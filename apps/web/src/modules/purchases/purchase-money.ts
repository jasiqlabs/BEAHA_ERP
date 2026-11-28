/** Exact display/input conversion; never calculate lawful totals in Web. */
export function paise(value:string):string|null{if(!/^(0|[1-9][0-9]{0,16})(\.[0-9]{1,2})?$/.test(value))return null;const [a,b='']=value.split('.');const n=BigInt(a)*100n+BigInt(b.padEnd(2,'0'));return n<=9223372036854775807n?n.toString():null;}
export function rupees(value:string){const n=BigInt(value);return (n/100n).toString()+'.'+(n%100n).toString().padStart(2,'0');}
