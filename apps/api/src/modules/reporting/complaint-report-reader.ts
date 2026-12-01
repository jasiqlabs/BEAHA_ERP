import type {Knex} from 'knex';
import type {IdentityAuthService} from '../identity/public.ts';
import {denied} from '../identity/public.ts';
import {complaintReport} from '../complaints/public.ts';
import {ScopedReportReader} from './scoped-report-reader.ts';
/** Compatibility wrapper for the existing focused complaint read boundary. */
export class ComplaintReportReader{
 private readonly reader:ScopedReportReader;
 constructor(auth:IdentityAuthService,reportDb:Knex,env:Readonly<Record<string,string|undefined>>=process.env){this.reader=new ScopedReportReader(auth,reportDb,env);}
 read(token:unknown,raw:unknown,today:string){
  return this.reader.read(token,'COMPLAINTS',raw,today,(tx,a,refs,input,anchor)=>{
   if(!input.from||!input.to)throw denied();
   return complaintReport(tx,a,refs,{from:input.from,to:input.to,status:input.dimensions.status,skuId:input.dimensions.skuId,product:input.dimensions.product,brand:input.dimensions.brand},input.limit,anchor);
  });
 }
}
