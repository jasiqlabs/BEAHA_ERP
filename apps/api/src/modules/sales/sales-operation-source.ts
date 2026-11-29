/** Internal, finite source binding. No public sale DTO, payment or source authority. */
export type FinanceOperationSource={kind:'FINANCE_DO';evidenceId:string};
export type EstimateOperationSource={kind:'ESTIMATE';estimateId:string;expectedVersion:string};
export type SaleOperationSource=FinanceOperationSource|EstimateOperationSource;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
export function canonicalSaleOperationSource(value:unknown):SaleOperationSource|undefined{
 if(value===undefined)return undefined;
 if(!value||typeof value!=='object'||Array.isArray(value)||![Object.prototype,null].includes(Object.getPrototypeOf(value)))throw Error('Review the original finance bill request.');
 const v=value as Record<string,unknown>;
 if(v.kind==='ESTIMATE'){
  if(Object.keys(v).length!==3||!Object.hasOwn(v,'estimateId')||!Object.hasOwn(v,'expectedVersion')||typeof v.estimateId!=='string'||!uuid.test(v.estimateId)||typeof v.expectedVersion!=='string'||!/^[1-9][0-9]{0,18}$/.test(v.expectedVersion)||BigInt(v.expectedVersion)>9223372036854775807n)throw Error('Review the original estimate conversion request.');
  return {kind:'ESTIMATE',estimateId:v.estimateId,expectedVersion:v.expectedVersion};
 }
 if(Object.keys(v).length!==2||!Object.hasOwn(v,'kind')||!Object.hasOwn(v,'evidenceId')||v.kind!=='FINANCE_DO'||typeof v.evidenceId!=='string'||!uuid.test(v.evidenceId))throw Error('Review the original finance bill request.');
 return {kind:'FINANCE_DO',evidenceId:v.evidenceId};
}
/** The evidence handle references immutable provider/DO/actor/branch/quote facts.
 * Ordinary operations retain the exact original payload and digest domain. */
export function saleOperationPayload<T>(input:T,requestKey:string,source?:SaleOperationSource){
 const binding=canonicalSaleOperationSource(source);
 return binding?{input,requestKey,source:binding}:{input,requestKey};
}
