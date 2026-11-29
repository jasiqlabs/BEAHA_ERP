/** D04 numbering policy: no assumed fiscal year, prefix, scope or active strategy. */
import {saleMinor,SalesInputError} from './sales-quote-input.ts';
export type BillingClass='GST'|'LAWFUL_NON_GST';
export type SeriesConfiguration={legalScopeKey:string;financialYearKey:string;classification:BillingClass;seriesKey:string;prefix:string;nextNumber:string;active:boolean;documentPolicyRef:string|null;version:string};
export type VerifiedSeriesPolicy={legalScopeKey:string;financialYearKey:string;classification:BillingClass;seriesKey:string;prefix:string;initialNumber:string;documentPolicyRef:string};
function reject(field:string,message:string):never{throw new SalesInputError(field,message);}
function label(v:unknown,field:string,max:number){if(typeof v!=='string'||!v.trim()||v.trim()!==v||[...v].length>max||/[\u0000-\u001f\u007f-\u009f\p{Surrogate}]/u.test(v))return reject(field,'Enter valid billing series details.');return v;}
export function billingClass(v:unknown):BillingClass{if(v!=='GST'&&v!=='LAWFUL_NON_GST')return reject('classification','Choose the legally applicable billing class.');return v;}
export function parseSeriesFields(v:unknown){
 if(!v||typeof v!=='object'||Array.isArray(v))return reject('series','Review the billing series details.');
 const x=v as Record<string,unknown>;
 if(Object.keys(x).some(k=>!['financialYearKey','classification','seriesKey','prefix','initialNumber'].includes(k)))return reject('series','Review the billing series details.');
 return {financialYearKey:label(x.financialYearKey,'financialYearKey',16),classification:billingClass(x.classification),seriesKey:label(x.seriesKey,'seriesKey',40),prefix:label(x.prefix,'prefix',40),initialNumber:saleMinor(x.initialNumber,'initialNumber',true)};
}
export function requireVerifiedSeries(scope:string,fields:ReturnType<typeof parseSeriesFields>,policy:VerifiedSeriesPolicy|null){
 if(!policy||policy.legalScopeKey!==scope||policy.financialYearKey!==fields.financialYearKey||policy.classification!==fields.classification||policy.seriesKey!==fields.seriesKey||policy.prefix!==fields.prefix||policy.initialNumber!==fields.initialNumber||!policy.documentPolicyRef)return reject('series','Verified legal document and numbering setup is required.');
 return policy;
}
/** A binding can only name an existing compatible active series, not create one. */
export function requireCompatibleBinding(scope:string,year:string,classification:BillingClass,series:SeriesConfiguration,policy:VerifiedSeriesPolicy|null){
 if(!policy||!series.active||!series.documentPolicyRef||series.legalScopeKey!==scope||series.financialYearKey!==year||series.classification!==classification||policy.legalScopeKey!==scope||policy.financialYearKey!==year||policy.classification!==classification||policy.seriesKey!==series.seriesKey||policy.prefix!==series.prefix||policy.documentPolicyRef!==series.documentPolicyRef)return reject('series','Choose an active verified series for this registration, financial year and billing class.');
 return series;
}
/** The allocated number is not a configuration revision. Never rewind or wrap. */
export function nextSeriesCounter(current:string){const n=BigInt(saleMinor(current,'nextNumber',true));if(n>=9223372036854775807n)return reject('series','The billing series has reached its supported limit. Contact your administrator.');return String(n+1n);}
