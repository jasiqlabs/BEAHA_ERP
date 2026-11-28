import type {Tx} from '../identity/public.ts';
import type {BillingClass,VerifiedSeriesPolicy} from './sales-series-policy.ts';
/** Numbering policy is installed only by a separately reviewed protected migration.
 * The application can read, never write, verification evidence or template revisions.
 * Call under the identity policy guard; protected policy changes acquire that guard
 * exclusively. SELECT-only app role must not use a row-locking SELECT here.
 * No default year, class, prefix, number or policy is synthesized. */
export async function verifiedBillingSeriesPolicy(tx:Tx,scope:string,registrationVersion:string,year:string,classification:BillingClass,key:string):Promise<VerifiedSeriesPolicy|null>{
 const row=await tx('sales_verified_series_policy').where({legal_scope_key:scope,registration_version:registrationVersion,financial_year_key:year,classification,series_key:key,active:true}).first('policy_ref','legal_scope_key','registration_version','financial_year_key','classification','series_key','prefix','initial_number','verification_ref','template_revision','active');
 if(!row||row.legal_scope_key!==scope||String(row.registration_version)!==registrationVersion||row.financial_year_key!==year||row.classification!==classification||row.series_key!==key||row.active!==true||!row.policy_ref||!row.verification_ref||!row.template_revision)return null;
 return {legalScopeKey:scope,financialYearKey:year,classification,seriesKey:key,prefix:String(row.prefix),initialNumber:String(row.initial_number),documentPolicyRef:String(row.policy_ref)};
}
