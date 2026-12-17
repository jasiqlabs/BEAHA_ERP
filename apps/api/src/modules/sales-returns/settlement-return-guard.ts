import type {Tx} from '../identity/public.ts';

/** BE16 owner-only presence check for a caller already holding the original sale
 * header lock and current authorization guard. No rows or monetary values leave
 * the return owner. Absence is authoritative only in that same transaction. */
export async function hasCommittedSaleReturn(tx:Tx,originalSaleRef:string):Promise<boolean>{
 const row=await tx('sales_returns_document').where({original_sale_id:originalSaleRef}).first('assembly_state');
 if(row===undefined)return false;
 // An inconsistent/in-progress row is not proof of absence. Block the new
 // settlement in either case; the caller must not infer debt reduction.
 return true;
}

/** Internal read adapter. The settlement owner must join only already-scoped
 * original invoice references; no amounts or party identities cross this seam. */
export function saleReturnRefsAt(tx:Tx,endExclusive:string){
 return tx('sales_returns_document').where('posted_at','<',endExclusive).distinct('original_sale_id as document_id');
}
