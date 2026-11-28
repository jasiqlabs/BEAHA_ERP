/** Customer-only projections. Minimal lookup never includes exact mobile, address or history. */
export const CUSTOMER_ACTION = Object.freeze({
  view:'customers.view', create:'customers.create', lookup:'customers.lookup', edit:'customers.edit', correct:'customers.correct_mobile',
});
export type CustomerRow = {id:string;name:string;mobile_e164:string;address:string|null;version:string};
export type CustomerMinimal = {id:string;name:string;mobileDisplay:string};
export function minimalCustomer(row: Pick<CustomerRow,'id'|'name'|'mobile_e164'>):CustomerMinimal {
  return {id:row.id,name:row.name,mobileDisplay:'+91 ••••••'+row.mobile_e164.slice(-4)};
}
/** For US001 create responses. Specific edit/detail actions are enabled only when their own story is delivered. */
export function createdCustomer(row:CustomerRow,actions:readonly string[]) {
  const minimal=minimalCustomer(row);
  return actions.includes(CUSTOMER_ACTION.view)
    ? {...minimal,mobile:row.mobile_e164,address:row.address,version:String(row.version),allowedActions:[CUSTOMER_ACTION.view]}
    : minimal;
}
export function operationConfirmation(row:{result_ref:string;result_version:string}) {
  return {state:'CONFIRMED' as const,resultRef:row.result_ref,resultVersion:String(row.result_version)};
}

/** A receipt confirms the original revision. Never present a later edited record as
 * the original create result or expose changed fields through create-only replay.
 */
export function customerCreateConfirmation(receipt:{result_ref:string;result_version:string},row:CustomerRow,actions:readonly string[]){
  const confirmed=operationConfirmation(receipt);
  return {...confirmed,customer:row.id===confirmed.resultRef&&row.version===confirmed.resultVersion?createdCustomer(row,actions):null};
}
