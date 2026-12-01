/** Approved receiving purposes from BE-12, BE-13, BE-15 and BE-19 DLDs.
 * These are not registered actions or delivered receiving owners. Runtime permission
 * must be granted by the actually delivered identity catalog when that owner exists.
 */
const PURPOSE_ACTIONS=Object.freeze([
 'sales.pos.quote','sales.pos.complete',
 'estimates.create','estimates.edit',
 'delivery.bookings.create','delivery.bookings.edit',
 'complaints.lookup','complaints.create','complaints.edit',
 'leads.create','leads.edit',
] as const);
export type CustomerPurpose=typeof PURPOSE_ACTIONS[number];
export function permittedCustomerPurpose(purpose:unknown,actions:readonly string[]):purpose is CustomerPurpose{
 return typeof purpose==='string'&&PURPOSE_ACTIONS.some(a=>a===purpose)&&actions.includes('customers.lookup')&&actions.includes(purpose);
}
