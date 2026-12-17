import type {Tx} from '../identity/public.ts';
/** Return owner-only presence under the already authorized original purchase lock.
 * Any existing row, including an unexpected assembly state, blocks new posting. */
export async function hasCommittedPurchaseReturn(tx:Tx,originalPurchaseRef:string):Promise<boolean>{
 const row=await tx('purchase_returns_document').where({original_purchase_id:originalPurchaseRef}).first('assembly_state');
 return row!==undefined;
}
