/** An unresolved customer or branch selection must never broaden a sales search. */
export type RegisterFilterDraft={scope:'all'|'branch';branchId?:string;from:string;to:string;invoice:string;mobile:string;customerId?:string;canLookup:boolean};
export function registerFilters(d:RegisterFilterDraft){
 if(d.scope==='branch'&&!d.branchId)return {ok:false as const,message:'Choose an assigned retail branch before filtering.'};
 if(d.from&&d.to&&d.from>d.to)return {ok:false as const,message:'Choose an end date on or after the start date.'};
 if(d.mobile.trim()&&(!d.canLookup||!d.customerId))return {ok:false as const,message:'Find and select a customer before applying the mobile filter, or clear the number.'};
 if(d.customerId&&!d.canLookup)return {ok:false as const,message:'Customer lookup is unavailable. Clear the customer filter.'};
 return {ok:true as const,query:{branchIds:d.scope==='branch'?d.branchId:undefined,from:d.from||undefined,to:d.to||undefined,invoiceSearch:d.invoice.trim()||undefined,customerId:d.mobile.trim()?d.customerId:undefined}};
}
