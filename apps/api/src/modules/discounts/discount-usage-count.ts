import type {Tx} from '../identity/public.ts';
/** Caller holds the coupon lock when enforcing a cap. Stop counting at the actual cap. */
export async function cappedUses(tx:Tx,couponId:string,cap:string|null):Promise<string>{
 if(cap===null)return '0'; // uncapped policy never uses this value as a displayed count
 const r=await tx.raw('SELECT count(*)::text AS uses FROM (SELECT 1 FROM discounts_coupon_use WHERE coupon_id=?::uuid LIMIT ?::bigint) AS bounded_uses',[couponId,cap]);
 return String(r.rows[0].uses);
}
