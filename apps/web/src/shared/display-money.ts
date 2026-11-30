export function displayMinor(v:string){const n=BigInt(v);return '₹'+(n/100n).toLocaleString('en-IN')+'.'+String(n%100n).padStart(2,'0');}
