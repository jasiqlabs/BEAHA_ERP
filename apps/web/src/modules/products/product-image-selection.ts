import {validProductImage} from './product-api.ts';

/** Client-side convenience only; the private upload owner validates decoded bytes. */
export function canAppendProductImages(count:number,files:readonly Blob[]){
 return Number.isInteger(count)&&count>=0&&files.length>0&&count+files.length<=6&&files.every(validProductImage);
}
/** Nonmutating image order; caller retains the saved/staged boundary until binding. */
export function moveProductImage<T>(items:readonly T[],from:number,to:number):T[]{
 const next=[...items];if(!Number.isInteger(from)||!Number.isInteger(to)||from<0||to<0||from>=next.length||to>=next.length)return next;
 const [item]=next.splice(from,1);next.splice(to,0,item!);return next;
}
