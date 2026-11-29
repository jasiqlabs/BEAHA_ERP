/** Product owner validates an optional POS price request on the same base-unit price basis. */
export class SalePriceError extends Error {
 readonly reason:'DENIED'|'INVALID'|'BELOW_MINIMUM';
 constructor(reason:SalePriceError['reason'],message:string){super(message);this.name='SalePriceError';this.reason=reason;}
}
const max=9223372036854775807n;
function minor(value:string){
 if(typeof value!=='string'||!/^(0|[1-9][0-9]{0,18})$/.test(value)||BigInt(value)>max)throw new SalePriceError('INVALID','Review the current item price.');
 return BigInt(value);
}
export function selectSalePrice(configured:string,minimum:string,requested:string|undefined,canOverride:boolean){
 const current=minor(configured),floor=minor(minimum);
 if(current===0n||floor>current)throw new SalePriceError('INVALID','Selling price is not configured correctly.');
 if(requested===undefined)return configured;
 if(!canOverride)throw new SalePriceError('DENIED','You are not authorized to change the selling price.');
 const next=minor(requested);
 if(next<floor)throw new SalePriceError('BELOW_MINIMUM','Review the selling price to meet the required minimum.');
 if(next===0n)throw new SalePriceError('INVALID','A zero selling price requires verified pricing setup.');
 return requested;
}
