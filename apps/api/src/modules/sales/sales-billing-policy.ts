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

/** Read the exact currently bound, verified numbering identity for an already
 * authorized branch and server-resolved fiscal year/class. No default, number
 * allocation or counter in review facts. Caller holds the identity policy guard. */
export async function currentSaleSeries(tx:Tx,scope:{branchId:string;registrationId:string;registrationVersion:string;financialYearKey:string;classification:BillingClass}){
 const {branchId,registrationId,registrationVersion,financialYearKey,classification}=scope;
 const r=await tx.raw(`SELECT s.id AS series_id,s.series_key,s.prefix,s.version AS series_version,
 b.version AS binding_version,p.policy_ref,p.template_revision
 FROM sales_series_binding b
 JOIN sales_series s ON s.id=b.series_id AND s.legal_scope_key=b.legal_scope_key
  AND s.financial_year_key=b.financial_year_key AND s.classification=b.classification
 JOIN sales_verified_series_policy p ON p.policy_ref=s.approved_document_policy_ref
  AND p.legal_scope_key=s.legal_scope_key AND p.financial_year_key=s.financial_year_key
  AND p.classification=s.classification AND p.series_key=s.series_key AND p.prefix=s.prefix
 JOIN locations_registration r ON r.id=p.registration_id AND r.active AND r.version=p.registration_version
 JOIN locations_location l ON l.id=b.location_id AND l.type='BRANCH' AND l.active AND l.registration_id=r.id
 WHERE b.location_id=?::uuid AND r.id=?::uuid AND r.version=?::bigint
  AND b.financial_year_key=? AND b.classification=? AND s.active AND p.active
  AND length(btrim(p.verification_ref))>0 AND length(btrim(p.template_revision))>0`,
 [branchId,registrationId,registrationVersion,financialYearKey,classification]);
 const row=r.rows[0];
 if(r.rows.length!==1||!row||!row.series_id||!row.series_key||!row.prefix||!row.policy_ref||!row.template_revision)return null;
 const seriesVersion=String(row.series_version),bindingVersion=String(row.binding_version);
 if(!/^[1-9][0-9]{0,18}$/.test(seriesVersion)||! /^[1-9][0-9]{0,18}$/.test(bindingVersion))return null;
 return {branchId,registrationId,registrationVersion,financialYearKey,classification,seriesRef:String(row.series_id),seriesKey:String(row.series_key),prefix:String(row.prefix),seriesVersion,bindingVersion,documentPolicyRef:String(row.policy_ref),templateRevision:String(row.template_revision)};
}
