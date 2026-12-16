import type {Tx} from '../identity/public.ts';
import type {verifiedTaxSnapshot} from './product-verified-tax.ts';
import {validReportDate} from '../../platform/report-input.ts';
/** Protected explicit legal applicability. No rate/rounding default and no
 * rule is supplied by the browser or inferred from a retail strategy. */
export type PurchaseLegalLocation={id:string;registration:{id:string;version:string;gstin:string|null;legalName:string;stateCode:string}|null};
export type PurchaseLegalContext={location:PurchaseLegalLocation;supplierRegistrationDisplay:string|null;placeOfSupplyCode:string|null};
type Tax=NonNullable<ReturnType<typeof verifiedTaxSnapshot>>;
const gstin=/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][A-Z0-9]Z[A-Z0-9]$/;
const state=/^[0-9]{2}$/;
const uid=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
/** Explain missing GST facts without exposing registration identifiers or legal evidence. */
export function purchaseGstSetupBlocker(ctx:PurchaseLegalContext):string|null{
 const reg=ctx.location.registration;
 if(!reg?.gstin||!gstin.test(reg.gstin)||reg.gstin.slice(0,2)!==reg.stateCode)
  return 'The receiving branch or warehouse needs a current verified GST registration. Ask your administrator to review the linked legal registration.';
 if(!ctx.supplierRegistrationDisplay||!gstin.test(ctx.supplierRegistrationDisplay)||!ctx.placeOfSupplyCode||!state.test(ctx.placeOfSupplyCode))
  return 'Supplier GSTIN and place of supply are required for the applicable GST purchase. Review the saved supplier invoice facts. If the legal options are unavailable, ask your administrator to configure verified purchase applicability.';
 return null;
}
type RuleRow={id:string;tax_policy_id:string;tax_policy_revision:string;location_id:string;registration_id:string|null;registration_version:string|null;supplier_state_code:string|null;place_of_supply_code:string|null;place_of_supply_label:string|null;scope_kind:'REGISTRATION'|'LOCATION';supply_mode:'INTRA_STATE'|'INTER_STATE'|'LAWFUL_NON_GST';basis:'INCLUSIVE'|'EXCLUSIVE';discount_treatment:'REDUCES_TAXABLE_VALUE';gross_rounding:'EXACT_PAISE'|'HALF_UP_PAISE';tax_rounding:'COMPONENT_HALF_UP'|'TOTAL_HALF_UP_CGST_FIRST'|'TOTAL_HALF_UP_SGST_FIRST';verification_ref:string;legal_basis_ref:string;active:boolean};
function bindings(location:PurchaseLegalLocation){return {location_id:location.id,registration_id:location.registration?.id??null,registration_version:location.registration?.version??null};}
export function verifiedPurchaseRule(row:RuleRow|undefined,tax:Tax,ctx:PurchaseLegalContext){
 if(!row||!uid.test(row.id)||row.tax_policy_id!==tax.policyId||String(row.tax_policy_revision)!==tax.revision||row.location_id!==ctx.location.id||row.registration_id!==(ctx.location.registration?.id??null)||(row.registration_version===null?null:String(row.registration_version))!==(ctx.location.registration?.version??null)||!['REGISTRATION','LOCATION'].includes(row.scope_kind)||row.scope_kind==='REGISTRATION'&&!ctx.location.registration||!['INCLUSIVE','EXCLUSIVE'].includes(row.basis)||row.discount_treatment!=='REDUCES_TAXABLE_VALUE'||!['EXACT_PAISE','HALF_UP_PAISE'].includes(row.gross_rounding)||!['COMPONENT_HALF_UP','TOTAL_HALF_UP_CGST_FIRST','TOTAL_HALF_UP_SGST_FIRST'].includes(row.tax_rounding)||!/^[0-9a-f]{64}$/.test(row.verification_ref)||typeof row.legal_basis_ref!=='string'||!row.legal_basis_ref.trim())return null;
 const supplier=ctx.supplierRegistrationDisplay,place=ctx.placeOfSupplyCode;
 if(supplier!==null&&!gstin.test(supplier)||place!==null&&!state.test(place)||row.supplier_state_code!==(supplier?.slice(0,2)??null)||row.place_of_supply_code!==place)return null;
 const strategy={basis:row.basis,discountTreatment:row.discount_treatment,grossRounding:row.gross_rounding,taxRounding:row.tax_rounding};
 const common={ruleRef:row.id,scope:row.scope_kind,policyRef:tax.policyId,policyVersion:tax.revision,strategy,verificationRef:row.verification_ref,legalBasisRef:row.legal_basis_ref,taxSnapshot:tax};
 if(tax.classification==='LAWFUL_NON_GST')return row.supply_mode==='LAWFUL_NON_GST'?{...common,tax:{classification:'LAWFUL_NON_GST' as const}}:null;
 const reg=ctx.location.registration;
 if(!reg||!reg.gstin||!gstin.test(reg.gstin)||reg.gstin.slice(0,2)!==reg.stateCode||!supplier||!place||row.scope_kind!=='REGISTRATION')return null;
 if(row.supply_mode==='INTRA_STATE'&&supplier.slice(0,2)===place)return {...common,tax:{classification:'GST' as const,supply:'INTRA_STATE' as const,rateBps:tax.rateBps,cgstBps:tax.cgstBps,sgstBps:tax.sgstBps,igstBps:0}};
 if(row.supply_mode==='INTER_STATE'&&supplier.slice(0,2)!==place)return {...common,tax:{classification:'GST' as const,supply:'INTER_STATE' as const,rateBps:tax.rateBps,cgstBps:0,sgstBps:0,igstBps:tax.igstBps}};
 return null;
}
export async function readVerifiedPurchaseRule(tx:Tx,tax:Tax,ctx:PurchaseLegalContext,businessDate:string){
 if(!validReportDate(businessDate))return null;
 const rows=await tx<RuleRow>('products_verified_purchase_rule').where({...bindings(ctx.location),tax_policy_id:tax.policyId,tax_policy_revision:tax.revision,supplier_state_code:ctx.supplierRegistrationDisplay?.slice(0,2)??null,place_of_supply_code:ctx.placeOfSupplyCode,active:true}).where('valid_from','<=',businessDate).whereRaw('(valid_to IS NULL OR valid_to>?::date)',[businessDate]).select('*').limit(2);
 return rows.length===1?verifiedPurchaseRule(rows[0],tax,ctx):null;
}
/** Only finite options applicable to the current receiving location and date;
 * no actual monetary rates or protected approval refs cross the DTO. */
export async function readPurchaseLegalOptions(tx:Tx,location:PurchaseLegalLocation,businessDate:string){
 const registration=location.registration,locationRegistrationLabel=registration?[registration.legalName,registration.gstin].filter(Boolean).join(' · '):null;
 if(!validReportDate(businessDate))throw new Error('Invalid purchase date');
 const rows=await tx('products_verified_purchase_rule as r').join('products_tax_policy as p','p.id','r.tax_policy_id').join('products_tax_class as c','c.id','p.class_id').where({'r.location_id':location.id,'r.registration_id':registration?.id??null,'r.registration_version':registration?.version??null,'r.active':true,'p.active':true,'c.active':true}).whereRaw('c.current_policy_id=p.id AND p.revision=r.tax_policy_revision AND p.classification=c.classification AND p.verification_ref IS NOT NULL AND p.legal_basis_ref IS NOT NULL AND p.rounding_strategy_key IS NOT NULL').where('r.valid_from','<=',businessDate).whereRaw('(r.valid_to IS NULL OR r.valid_to>?::date)',[businessDate]).where('p.effective_from','<=',businessDate).whereRaw('(p.effective_to IS NULL OR p.effective_to>?::date)',[businessDate]).distinct('r.supplier_state_code','r.place_of_supply_code','r.place_of_supply_label').limit(10001) as Pick<RuleRow,'supplier_state_code'|'place_of_supply_code'|'place_of_supply_label'>[];
 if(rows.length>10000)throw new Error('Purchase legal option bound');
 const supplierStates=new Set<string>(),places=new Map<string,string>();
 for(const row of rows){if(row.supplier_state_code!==null){if(!state.test(row.supplier_state_code))throw new Error('Invalid protected supplier state');supplierStates.add(row.supplier_state_code);}
  if(row.place_of_supply_code!==null){const code=row.place_of_supply_code,label=row.place_of_supply_label;if(!state.test(code)||typeof label!=='string'||!label.trim()||[...label].length>120||/[\u0000-\u001f\u007f]/u.test(label)||places.has(code)&&places.get(code)!==label)throw new Error('Invalid protected place option');places.set(code,label);}
 }
 return {supplierStates:[...supplierStates].sort(),places:[...places].sort(([a],[b])=>a.localeCompare(b)).map(([code,label])=>({code,label})),locationRegistrationLabel};
}
