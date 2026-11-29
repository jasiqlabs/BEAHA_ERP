import type {BillingSeriesCreate,BillingSeriesStatus,BillingBindingSave} from '@beaha/contracts';
import {read,write,params,segment} from '../identity/admin-api.ts';
import {parseBillingPage,parseBillingOperation} from './billing-response.ts';
export type BillingCommand={kind:'create';body:Omit<BillingSeriesCreate,'requestKey'>}|{kind:'status';id:string;body:Omit<BillingSeriesStatus,'requestKey'>}|{kind:'binding';body:Omit<BillingBindingSave,'requestKey'>};
export const billingApi={
 list(branchId:string,bindings:boolean,cursor?:string){return read('/billing/'+(bindings?'series-bindings':'series')+params({branchId,cursor,limit:25})).then(v=>parseBillingPage(v,bindings));},
 async binding(branchId:string,financialYearKey:string,classification:string){return parseBillingPage(await read('/billing/series-bindings'+params({branchId,financialYearKey,classification,limit:2})),true);},
 execute(command:BillingCommand&{requestKey:string},csrf:string){const body={...command.body,requestKey:command.requestKey};if(command.kind==='create')return write('/billing/series','POST',body,csrf).then(parseBillingOperation);if(command.kind==='status')return write('/billing/series/'+segment(command.id),'PATCH',body,csrf).then(parseBillingOperation);return write('/billing/series-bindings',command.body.expectedVersion===undefined?'POST':'PATCH',body,csrf).then(parseBillingOperation);},
 operation(key:string,action:string){return read('/billing/operations/'+segment(key)+params({action})).then(parseBillingOperation);}
};
