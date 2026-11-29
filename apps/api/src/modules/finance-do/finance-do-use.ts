import {createHash} from 'node:crypto';
import type {Tx} from '../identity/public.ts';
/** Internal candidate only. Caller owns the identity guard, location and
 * current provider lock. Never accept this context directly from HTTP. */
export type DoUseContext={providerId:string;doNumber:string;evidenceId:string;actorId:string;branchId:string;customerId:string;providerRevision:string;policyRevision:string;expectedFinanceMinor:string;payableMinor:string;actualCustomerMinor:string};
const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(v);
const max=9223372036854775807n;
const minor=(v:unknown):v is string=>typeof v==='string'&&/^(0|[1-9][0-9]{0,18})$/.test(v)&&BigInt(v)<=max;
const version=(v:unknown):v is string=>minor(v)&&v!=='0';
export function validDoUseContext(c:DoUseContext){
 return !!c&&[c.providerId,c.evidenceId,c.actorId,c.branchId,c.customerId].every(uuid)&&typeof c.doNumber==='string'&&c.doNumber.length>0&&c.doNumber.length<=256&&c.doNumber.trim()===c.doNumber&&!/[\p{Cc}\p{Cf}\p{Cs}\uFFFD]/u.test(c.doNumber)&&version(c.providerRevision)&&typeof c.policyRevision==='string'&&/^[0-9a-f]{64}$/.test(c.policyRevision)&&minor(c.expectedFinanceMinor)&&minor(c.payableMinor)&&minor(c.actualCustomerMinor)&&BigInt(c.expectedFinanceMinor)>0n&&BigInt(c.expectedFinanceMinor)+BigInt(c.actualCustomerMinor)<=BigInt(c.payableMinor);
}
export function doUseLockKey(providerId:string,doNumber:string){
 if(!uuid(providerId)||typeof doNumber!=='string'||!doNumber||doNumber.length>256||doNumber.trim()!==doNumber||/[\p{Cc}\p{Cf}\p{Cs}\uFFFD]/u.test(doNumber))throw Error('Review the current finance DO.');
 return 'finance-do-use:'+createHash('sha256').update(JSON.stringify([providerId,doNumber])).digest('hex');
}
/** Acquire before customer/product/coupon/wallet/stock/series locks. Duplicate
 * result intentionally reveals no other sale, customer, actor or location. */
export async function lockFinanceDoUse(tx:Tx,c:Pick<DoUseContext,'providerId'|'doNumber'>){
 const key=doUseLockKey(c.providerId,c.doNumber);
 await tx.raw('SELECT pg_advisory_xact_lock(hashtextextended(?,0))',[key]);
 const prior=await tx('finance_do_use').where({provider_id:c.providerId,do_number:c.doNumber}).first('provider_id');
 if(prior)return {status:'DO_ALREADY_USED' as const};
 return {status:'DO_AVAILABLE' as const};
}
/** Called only in the same sales assembly transaction while the sale is
 * ASSEMBLING. Database guard independently verifies the actual source and sale.
 * Never catch an insert failure inside the owner transaction. No receipt claim. */
export async function insertFinanceDoUse(tx:Tx,c:DoUseContext,saleId:string){
 if(!validDoUseContext(c)||!uuid(saleId))throw Error('Review the current finance allocation.');
 await tx('finance_do_use').insert({sale_id:saleId,evidence_id:c.evidenceId,provider_id:c.providerId,do_number:c.doNumber,expected_finance_minor:c.expectedFinanceMinor});
 return {status:'DO_USE_ASSEMBLED' as const};
}
