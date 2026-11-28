import type {Tx} from '../identity/public.ts';
import type {BillingClass,VerifiedSeriesPolicy} from './sales-series-policy.ts';
/** D04 has no approved legal document/numbering strategy at present.
 * Only a reviewed server-owned strategy may replace this fail-closed resolver.
 * Never accept a policy reference from a browser, seed an illustrative policy, or infer legal status from a GSTIN. */
export async function verifiedBillingSeriesPolicy(_tx:Tx,_scope:string,_year:string,_classification:BillingClass,_key:string):Promise<VerifiedSeriesPolicy|null>{return null;}
