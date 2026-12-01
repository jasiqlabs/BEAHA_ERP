import type {FinanceEmailSettingsInput,SaleSummary} from '@beaha/contracts';
import {read,write,record,bad,string,segment} from '../identity/admin-api.ts';
import {RequestFault} from '../../shared/api.ts';
import {parseEmailSettings,parseFinanceHistory,parseEmailProcess,parseCompletionEmailStatus} from './finance-email-response.ts';
const provider=(id:string)=>'/finance-do/providers/'+segment(id)+'/invoice-email';
const history=(id:string)=>'/finance-do/cashier/sales/'+segment(id);
function confirmed(v:unknown,id:string){const x=record(v);if(x.state!=='CONFIRMED'||x.providerRef!==id||Object.keys(x).length!==3)return bad();const version=string(x.version);if(!/^[1-9][0-9]{0,18}$/.test(version)||BigInt(version)>9223372036854775807n)return bad();return {resultRef:id,resultVersion:version};}
export const financeEmailApi={
 settings(id:string){return read(provider(id)).then(parseEmailSettings);},
 save(id:string,input:FinanceEmailSettingsInput,csrf:string){return write(provider(id),'POST',input,csrf).then(v=>confirmed(v,id));},
 async operation(id:string,key:string){const v=record(await read(provider(id)+'/operations/'+segment(key)));if(v.state==='UNKNOWN')throw new RequestFault(404,{code:'NOT_FOUND',message:'The change is not confirmed yet. Check its status before retrying.'});return confirmed(v,id);},
 completionStatus(id:string){return read(history(id)+'/invoice-email/status').then(parseCompletionEmailStatus);},
 history(sale:SaleSummary){return read(history(sale.id)+'/history').then(v=>parseFinanceHistory(v,sale));},
 resume(id:string,csrf:string){return write(history(id)+'/invoice-email/resume','POST',{},csrf).then(parseEmailProcess);},
 process(id:string,csrf:string){return write(history(id)+'/invoice-email','POST',{},csrf).then(parseEmailProcess);}
};
