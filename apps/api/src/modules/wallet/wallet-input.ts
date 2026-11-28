import {id,invalid} from '../identity/public.ts';
import {positiveMinor} from './wallet-policy.ts';
export const CREDIT='wallet.credit',BALANCE='wallet.balance_view',HISTORY='wallet.history_view';
export function fields(value:unknown,required:readonly string[],optional:readonly string[]=[]){if(!value||typeof value!=='object'||Array.isArray(value))throw invalid('request','Review the entered details.');const x=value as Record<string,unknown>;if(required.some(k=>!Object.hasOwn(x,k))||Object.keys(x).some(k=>!required.includes(k)&&!optional.includes(k)))throw invalid('request','Review the entered details.');return x;}
export function amountMinor(v:unknown){if(!positiveMinor(v))throw invalid('amountMinor','Enter a positive INR amount with up to two decimal places.');return v;}
export function creditInput(v:unknown){const x=fields(v,['locationId','amountMinor','requestKey']);return {locationId:id(x.locationId,'locationId'),amountMinor:amountMinor(x.amountMinor),requestKey:id(x.requestKey,'requestKey')};}
