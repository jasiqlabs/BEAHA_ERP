import type {ProductTaxView,LocationView,RegistrationView} from '@beaha/contracts';
import {FormInputFault} from '../../shared/api.ts';

export const retailStrategies=[
 {key:'INCL_REDUCING_UP_CGST_UP',label:'Discount reduces taxable value · CGST first · rupee tie up'},
 {key:'INCL_REDUCING_UP_SGST_UP',label:'Discount reduces taxable value · SGST first · rupee tie up'},
 {key:'INCL_REDUCING_UP_CGST_DOWN',label:'Discount reduces taxable value · CGST first · rupee tie down'},
 {key:'INCL_REDUCING_UP_SGST_DOWN',label:'Discount reduces taxable value · SGST first · rupee tie down'},
 {key:'INCL_NONREDUCING_UP_CGST_UP',label:'Discount does not reduce taxable value · CGST first · rupee tie up'},
 {key:'INCL_NONREDUCING_UP_SGST_UP',label:'Discount does not reduce taxable value · SGST first · rupee tie up'},
 {key:'INCL_NONREDUCING_UP_CGST_DOWN',label:'Discount does not reduce taxable value · CGST first · rupee tie down'},
 {key:'INCL_NONREDUCING_UP_SGST_DOWN',label:'Discount does not reduce taxable value · SGST first · rupee tie down'}
] as const;
export const scopeOptions=[{key:'REGISTRATION',label:'Legal registration'},{key:'LOCATION',label:'Receiving location (lawful non-GST only)'}] as const;
export const supplyOptions=[{key:'INTRA_STATE',label:'Intrastate GST'},{key:'INTER_STATE',label:'Interstate GST'},{key:'LAWFUL_NON_GST',label:'Lawful non-GST'}] as const;
export const basisOptions=[{key:'INCLUSIVE',label:'Inclusive'},{key:'EXCLUSIVE',label:'Exclusive'}] as const;
export const discountOptions=[{key:'REDUCES_TAXABLE_VALUE',label:'Discount reduces taxable value'}] as const;
export const grossOptions=[{key:'EXACT_PAISE',label:'Exact paise only'},{key:'HALF_UP_PAISE',label:'Round to nearest paise, ties up'}] as const;
export const taxOptions=[{key:'COMPONENT_HALF_UP',label:'Round each component, ties up'},{key:'TOTAL_HALF_UP_CGST_FIRST',label:'Round total tax, CGST first on component tie'},{key:'TOTAL_HALF_UP_SGST_FIRST',label:'Round total tax, SGST first on component tie'}] as const;
export type PurchaseProposal={supplierStateCode:string;placeOfSupplyCode:string;placeOfSupplyLabel:string;scopeKind:string;supplyMode:string;basis:string;discountTreatment:string;grossRounding:string;taxRounding:string;validFrom:string;validTo:string};
export const emptyProposal:PurchaseProposal={supplierStateCode:'',placeOfSupplyCode:'',placeOfSupplyLabel:'',scopeKind:'',supplyMode:'',basis:'',discountTreatment:'',grossRounding:'',taxRounding:'',validFrom:'',validTo:''};
const uid=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const gstin=/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][A-Z0-9]Z[A-Z0-9]$/;
function fail(message:string):never{throw new FormInputFault(message);}
function choose(value:string,options:readonly {key:string}[],label:string){if(!options.some(x=>x.key===value))fail('Select '+label+'.');return value;}
function day(value:string){if(!/^[1-9][0-9]{3}-[0-9]{2}-[0-9]{2}$/.test(value))return false;const d=new Date(value+'T00:00:00Z');return Number.isFinite(+d)&&d.toISOString().slice(0,10)===value;}
function rev(value:string){return /^[1-9][0-9]{0,18}$/.test(value)&&BigInt(value)<=9223372036854775807n;}
export function readyTaxDraft(row:ProductTaxView){
 const d=row.draft;
 if(!d||!d.effectiveFrom||!day(d.effectiveFrom)||d.effectiveTo!==null&&(!day(d.effectiveTo)||d.effectiveTo<=d.effectiveFrom)||row.active&&row.classification!==d.classification)return false;
 const rates=[d.rateBps,d.cgstBps,d.sgstBps,d.igstBps];
 if(d.classification==='LAWFUL_NON_GST')return d.basis===null&&rates.every(v=>v===null);
 if(d.classification!=='GST'||d.basis!=='INCLUSIVE'||!rates.every(v=>typeof v==='number'&&Number.isInteger(v)&&v>=0&&v<=10000))return false;
 return d.cgstBps===d.sgstBps&&d.cgstBps! + d.sgstBps! === d.rateBps&&d.igstBps===d.rateBps;
}
export function buildTaxReviewPacket(row:ProductTaxView,requestId:string,retailStrategy:string,rule:PurchaseProposal|null,location:LocationView|null,registration:RegistrationView|null){
 if(!readyTaxDraft(row)||!uid.test(row.id)||!uid.test(requestId)||!rev(row.version)||!row.draft||!rev(row.draft.revision))fail('Save a complete tax draft with applicable dates and rates before preparing review.');
 const d=row.draft,gst=d.classification==='GST';
 if(row.active&&!rule)fail('Prepare a purchase applicability rule for this protected policy.');
 const purchaseRules=[];
 if(rule){
  if(!location?.active||!uid.test(location.id)||location.registrationId===undefined||location.registrationId!==null&&(!registration?.active||registration.id!==location.registrationId||!uid.test(registration.id)||!rev(registration.version))||location.registrationId===null&&registration!==null)fail('Select a current authorized receiving location and review its linked registration.');
  if(gst&&(!registration?.gstin||!gstin.test(registration.gstin)||registration.gstin.slice(0,2)!==registration.stateCode))fail('Link a current receiving GST registration before preparing GST purchase applicability.');
  const scope=choose(rule.scopeKind,scopeOptions,'legal scope'),supply=choose(rule.supplyMode,supplyOptions,'supply mode');
  const supplier=rule.supplierStateCode.trim()||null,place=rule.placeOfSupplyCode.trim()||null,label=rule.placeOfSupplyLabel.trim()||null;
  if(supplier!==null&&!/^\d{2}$/.test(supplier)||place!==null&&!/^\d{2}$/.test(place)||(place===null)!==(label===null)||label!==null&&([...label].length>120||/[\u0000-\u001f\u007f]/u.test(label)))fail('Review the supplier state and place of supply code and label.');
  if(scope==='REGISTRATION'&&!registration||gst&&(scope!=='REGISTRATION'||supplier===null||place===null||supply==='LAWFUL_NON_GST'||(supply==='INTRA_STATE')!==(supplier===place))||!gst&&supply!=='LAWFUL_NON_GST')fail('Review the proposed classification, supply mode and registration scope.');
  if(!day(rule.validFrom)||rule.validFrom<d.effectiveFrom!||rule.validTo&&(!day(rule.validTo)||rule.validTo<=rule.validFrom)||d.effectiveTo!==null&&(!rule.validTo||rule.validTo>d.effectiveTo))fail('Purchase applicability dates must be within the saved tax policy interval.');
  purchaseRules.push({locationId:location.id,expectedRegistrationId:registration?.id??null,expectedRegistrationVersion:registration?.version??null,supplierStateCode:supplier,placeOfSupplyCode:place,placeOfSupplyLabel:label,scopeKind:scope,supplyMode:supply,basis:choose(rule.basis,basisOptions,'purchase tax basis'),discountTreatment:choose(rule.discountTreatment,discountOptions,'purchase discount treatment'),grossRounding:choose(rule.grossRounding,grossOptions,'purchase gross rounding'),taxRounding:choose(rule.taxRounding,taxOptions,'purchase tax rounding'),validFrom:rule.validFrom,validTo:rule.validTo||null,legalBasisRef:'',evidenceSha256:'',expectedRuleId:null});
 }
 return {schemaVersion:1,targetHost:'',database:'',requestId,taxClassId:row.id,expectedClassVersion:row.version,expectedPolicyRevision:d.revision,approvalRef:'',mode:row.active?'CONFIGURE_PURCHASE':'ACTIVATE_DRAFT',policyApproval:row.active?null:{strategyKey:choose(retailStrategy,retailStrategies,'proposed retail calculation strategy'),legalBasisRef:'',evidenceSha256:''},purchaseRules};
}
