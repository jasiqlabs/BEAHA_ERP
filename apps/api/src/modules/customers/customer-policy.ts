/** Customer-only projections. Minimal lookup never includes exact mobile, address or history. */
export const CUSTOMER_ACTION = Object.freeze({
  view:'customers.view', create:'customers.create', lookup:'customers.lookup', edit:'customers.edit', correct:'customers.correct_mobile',
});
export type CustomerRow = {id:string;name:string;mobile_e164:string;address:string|null;version:string};
export type CustomerMinimal = {id:string;name:string;mobileDisplay:string};
export function minimalCustomer(row: Pick<CustomerRow,'id'|'name'|'mobile_e164'>):CustomerMinimal {
  return {id:row.id,name:row.name,mobileDisplay:'+91 ••••••'+row.mobile_e164.slice(-4)};
}
/** Directory-only projection. Call only after customers.view and current branch authorization. */
export function directoryCustomer(row:Pick<CustomerRow,'id'|'name'|'mobile_e164'|'address'>&{created_at:Date|string}){
 return {...minimalCustomer(row),address:row.address,createdAt:new Date(row.created_at).toISOString()};
}
/** Specific record projection. Directory and history are never implied by edit/correction. */
export function customerDetail(row:CustomerRow,actions:readonly string[]){
 const A=CUSTOMER_ACTION,allowedActions=[A.view,A.edit,A.correct].filter(a=>actions.includes(a));
 if(!allowedActions.length)return null;
 return {...minimalCustomer(row),version:String(row.version),allowedActions,
  ...(actions.includes(A.view)||actions.includes(A.correct)?{mobile:row.mobile_e164}:{}),
  ...(actions.includes(A.view)||actions.includes(A.edit)?{address:row.address}:{})};
}
/** Create-only replay remains minimal; detail is granted explicitly through the record endpoint. */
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
