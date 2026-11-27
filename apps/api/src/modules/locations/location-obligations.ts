import type {Tx} from '../identity/public.ts';
export type ObligationState='CLEAR'|'BLOCKED'|'UNKNOWN';
export type LocationObligationCheck=(locationId:string,tx:Tx)=>Promise<ObligationState>;
/** Only actual delivered owner checkers are composed; absent future owners have no current obligations. */
export async function checkObligations<T>(locationId:string,tx:T,checks:readonly ((id:string,tx:T)=>Promise<ObligationState>)[]):Promise<ObligationState>{
 for(const check of checks){try{const result=await check(locationId,tx);if(result==='BLOCKED')return 'BLOCKED';if(result!=='CLEAR')return 'UNKNOWN';}catch{return 'UNKNOWN';}}
 return 'CLEAR';
}
