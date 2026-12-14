/** Display only authoritative values. Formatted money is never converted through Number. */
export function summaryValue(value:number|string|undefined,busy:boolean):string{
 if(busy||value===undefined)return '—';
 return typeof value==='number'?value.toLocaleString('en-IN'):value;
}
