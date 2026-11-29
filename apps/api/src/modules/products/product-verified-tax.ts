/** Existing BE05 policy owner projection. No tax policy can be created by a
 * receiving module or a browser. A protected verified revision is required. */
export type TaxStrategyKey='INCL_REDUCING_UP_CGST_UP'|'INCL_REDUCING_UP_SGST_UP'|'INCL_REDUCING_UP_CGST_DOWN'|'INCL_REDUCING_UP_SGST_DOWN'|'INCL_NONREDUCING_UP_CGST_UP'|'INCL_NONREDUCING_UP_SGST_UP'|'INCL_NONREDUCING_UP_CGST_DOWN'|'INCL_NONREDUCING_UP_SGST_DOWN'|'EXCL_REDUCING_UP_CGST_UP'|'EXCL_REDUCING_UP_SGST_UP'|'EXCL_REDUCING_UP_CGST_DOWN'|'EXCL_REDUCING_UP_SGST_DOWN'|'EXCL_NONREDUCING_UP_CGST_UP'|'EXCL_NONREDUCING_UP_SGST_UP'|'EXCL_NONREDUCING_UP_CGST_DOWN'|'EXCL_NONREDUCING_UP_SGST_DOWN';
export const RETAIL_STRATEGIES:readonly TaxStrategyKey[]=Object.freeze(['INCL_REDUCING_UP_CGST_UP','INCL_REDUCING_UP_SGST_UP','INCL_REDUCING_UP_CGST_DOWN','INCL_REDUCING_UP_SGST_DOWN','INCL_NONREDUCING_UP_CGST_UP','INCL_NONREDUCING_UP_SGST_UP','INCL_NONREDUCING_UP_CGST_DOWN','INCL_NONREDUCING_UP_SGST_DOWN','EXCL_REDUCING_UP_CGST_UP','EXCL_REDUCING_UP_SGST_UP','EXCL_REDUCING_UP_CGST_DOWN','EXCL_REDUCING_UP_SGST_DOWN','EXCL_NONREDUCING_UP_CGST_UP','EXCL_NONREDUCING_UP_SGST_UP','EXCL_NONREDUCING_UP_CGST_DOWN','EXCL_NONREDUCING_UP_SGST_DOWN']);
type PolicyRow={id:string;class_id:string;revision:unknown;classification:unknown;active:unknown;effective_from:unknown;effective_to:unknown;rate_bps:unknown;cgst_bps:unknown;sgst_bps:unknown;igst_bps:unknown;basis:unknown;rounding_strategy_key:unknown;legal_basis_ref:unknown;verification_ref:unknown};
type ClassRow={id:string;version:unknown;classification:unknown;active:unknown;current_policy_id:unknown};
function bps(x:unknown):x is number{return typeof x==='number'&&Number.isInteger(x)&&x>=0&&x<=10000;}
function present(x:unknown):x is string{return typeof x==='string'&&x.trim().length>0;}
function revision(x:unknown){return /^[1-9][0-9]{0,18}$/.test(String(x));}
function day(x:unknown):x is string{if(typeof x!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(x))return false;const d=new Date(x+'T00:00:00Z');return Number.isFinite(+d)&&d.toISOString().slice(0,10)===x;}
export function verifiedTaxSnapshot(c:ClassRow|undefined,p:PolicyRow|undefined,businessDate:string){
 if(!c||!p||c.active!==true||p.active!==true||c.id!==p.class_id||c.current_policy_id!==p.id||c.classification!==p.classification||!revision(c.version)||!revision(p.revision)||!day(businessDate)||!day(p.effective_from)||p.effective_from>businessDate||p.effective_to!==null&&(!day(p.effective_to)||p.effective_to<=businessDate)||!present(p.legal_basis_ref)||!present(p.verification_ref)||!RETAIL_STRATEGIES.some(k=>k===p.rounding_strategy_key))return null;
 const common={policyId:p.id,classId:c.id,classVersion:String(c.version),revision:String(p.revision),strategyKey:p.rounding_strategy_key as TaxStrategyKey,effectiveFrom:p.effective_from,effectiveTo:p.effective_to as string|null};
 if(p.classification==='LAWFUL_NON_GST'){
  if(!common.strategyKey.startsWith('INCL_')||[p.rate_bps,p.cgst_bps,p.sgst_bps,p.igst_bps,p.basis].some(x=>x!==null))return null;
  return {...common,classification:'LAWFUL_NON_GST' as const};
 }
 if(p.classification!=='GST'||(p.basis!=='INCLUSIVE'&&p.basis!=='EXCLUSIVE')||!common.strategyKey.startsWith(p.basis==='INCLUSIVE'?'INCL_':'EXCL_')||!bps(p.rate_bps)||!bps(p.cgst_bps)||!bps(p.sgst_bps)||!bps(p.igst_bps)||p.cgst_bps+p.sgst_bps!==p.rate_bps||p.cgst_bps!==p.sgst_bps||p.igst_bps!==p.rate_bps)return null;
 return {...common,classification:'GST' as const,basis:p.basis as 'INCLUSIVE'|'EXCLUSIVE',rateBps:p.rate_bps,cgstBps:p.cgst_bps,sgstBps:p.sgst_bps,igstBps:p.igst_bps};
}
