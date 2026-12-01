export function displayMinor(v:string){const n=BigInt(v);return '₹'+(n/100n).toLocaleString('en-IN')+'.'+String(n%100n).padStart(2,'0');}

const MAX_MINOR=9223372036854775807n;
export function rupeesToMinor(value:string):string|null{if(!/^(0|[1-9][0-9]{0,16})(?:\.[0-9]{1,2})?$/.test(value))return null;const [w,f='']=value.split('.'),n=BigInt(w)*100n+BigInt(f.padEnd(2,'0'));return n<=MAX_MINOR?String(n):null;}
