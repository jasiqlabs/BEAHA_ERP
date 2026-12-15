// BE05: protected, one-shot provisioning of already reviewed tax facts.
// No HTTP endpoint, application credentials, defaults or statutory verification.
import {createHash,randomUUID,timingSafeEqual} from 'node:crypto';
import {pathToFileURL} from 'node:url';

export class ProvisionFault extends Error {}
const fail=message=>{throw new ProvisionFault(message);};
const uid=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const digestPattern=/^[0-9a-f]{64}$/;
const state=/^[0-9]{2}$/;
const gstin=/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][A-Z0-9]Z[A-Z0-9]$/;
const maxVersion=9223372036854775807n;
const strategies=['INCL_REDUCING_UP_CGST_UP','INCL_REDUCING_UP_SGST_UP','INCL_REDUCING_UP_CGST_DOWN','INCL_REDUCING_UP_SGST_DOWN','INCL_NONREDUCING_UP_CGST_UP','INCL_NONREDUCING_UP_SGST_UP','INCL_NONREDUCING_UP_CGST_DOWN','INCL_NONREDUCING_UP_SGST_DOWN'];
function shape(x,keys){
 if(!x||typeof x!=='object'||Array.isArray(x)||Object.keys(x).length!==keys.length||keys.some(k=>!Object.hasOwn(x,k)))fail('Review the approved manifest fields.');
 return x;
}
function select(v,values){if(!values.includes(v))fail('Review the approved calculation or applicability option.');return v;}
function identifier(v){if(typeof v!=='string'||!uid.test(v))fail('Review the selected record reference.');return v.toLowerCase();}
function version(v){if(typeof v!=='string'||!/^[1-9][0-9]{0,18}$/.test(v)||BigInt(v)>maxVersion)fail('Review the expected record version.');return v;}
function nullable(v,fn){return v===null?null:fn(v);}
function safeRef(v,max=200){if(typeof v!=='string'||!v||v!==v.trim()||[...v].length>max||/[\u0000-\u001f\u007f]/u.test(v))fail('A valid approved evidence or business reference is required.');return v;}
function evidence(v){if(typeof v!=='string'||!digestPattern.test(v))fail('Supply the reviewed evidence SHA-256.');return v;}
function date(v){if(typeof v!=='string'||!/^[1-9][0-9]{3}-[0-9]{2}-[0-9]{2}$/.test(v))fail('Review the effective dates.');const d=new Date(v+'T00:00:00Z');if(!Number.isFinite(+d)||d.toISOString().slice(0,10)!==v)fail('Review the effective dates.');return v;}
function stateCode(v){if(typeof v!=='string'||!state.test(v))fail('Review the approved state code.');return v;}
function parseRule(raw){
 const x=shape(raw,['locationId','expectedRegistrationId','expectedRegistrationVersion','supplierStateCode','placeOfSupplyCode','placeOfSupplyLabel','scopeKind','supplyMode','basis','discountTreatment','grossRounding','taxRounding','validFrom','validTo','legalBasisRef','evidenceSha256','expectedRuleId']);
 const r={locationId:identifier(x.locationId),expectedRegistrationId:nullable(x.expectedRegistrationId,identifier),expectedRegistrationVersion:nullable(x.expectedRegistrationVersion,version),supplierStateCode:nullable(x.supplierStateCode,stateCode),placeOfSupplyCode:nullable(x.placeOfSupplyCode,stateCode),placeOfSupplyLabel:nullable(x.placeOfSupplyLabel,v=>safeRef(v,120)),scopeKind:select(x.scopeKind,['REGISTRATION','LOCATION']),supplyMode:select(x.supplyMode,['INTRA_STATE','INTER_STATE','LAWFUL_NON_GST']),basis:select(x.basis,['INCLUSIVE','EXCLUSIVE']),discountTreatment:select(x.discountTreatment,['REDUCES_TAXABLE_VALUE']),grossRounding:select(x.grossRounding,['EXACT_PAISE','HALF_UP_PAISE']),taxRounding:select(x.taxRounding,['COMPONENT_HALF_UP','TOTAL_HALF_UP_CGST_FIRST','TOTAL_HALF_UP_SGST_FIRST']),validFrom:date(x.validFrom),validTo:nullable(x.validTo,date),legalBasisRef:safeRef(x.legalBasisRef),evidenceSha256:evidence(x.evidenceSha256),expectedRuleId:nullable(x.expectedRuleId,identifier)};
 if((r.expectedRegistrationId===null)!==(r.expectedRegistrationVersion===null)||(r.placeOfSupplyCode===null)!==(r.placeOfSupplyLabel===null)||r.scopeKind==='REGISTRATION'&&r.expectedRegistrationId===null||r.validTo!==null&&r.validTo<=r.validFrom)fail('Review the registration, place of supply and validity interval.');
 if(r.supplyMode!=='LAWFUL_NON_GST'&&(r.scopeKind!=='REGISTRATION'||r.expectedRegistrationId===null||r.supplierStateCode===null||r.placeOfSupplyCode===null||(r.supplyMode==='INTRA_STATE')!==(r.supplierStateCode===r.placeOfSupplyCode)))fail('Review the approved GST registration and supply mode.');
 return r;
}
export function parseManifest(raw){
 const x=shape(raw,['schemaVersion','targetHost','database','requestId','taxClassId','expectedClassVersion','expectedPolicyRevision','approvalRef','mode','policyApproval','purchaseRules']);
 if(x.schemaVersion!==1||!Array.isArray(x.purchaseRules)||x.purchaseRules.length>100)fail('Review the manifest version and purchase rule limit.');
 const mode=select(x.mode,['ACTIVATE_DRAFT','CONFIGURE_PURCHASE']);
 const host=safeRef(x.targetHost,253),database=safeRef(x.database,63);
 if(host!==host.toLowerCase()||/[/@?#\s]/u.test(host)||/[\/\s]/u.test(database))fail('Review the exact database target.');
 let policyApproval=null;
 if(mode==='ACTIVATE_DRAFT'){
  const p=shape(x.policyApproval,['strategyKey','legalBasisRef','evidenceSha256']);
  policyApproval={strategyKey:select(p.strategyKey,strategies),legalBasisRef:safeRef(p.legalBasisRef),evidenceSha256:evidence(p.evidenceSha256)};
 }else if(x.policyApproval!==null||x.purchaseRules.length===0)fail('Select the existing verified policy and at least one purchase rule.');
 const purchaseRules=x.purchaseRules.map(parseRule);
 const keys=new Set(),places=new Map();
 for(const r of purchaseRules){
  const k=JSON.stringify([r.locationId,r.expectedRegistrationId,r.expectedRegistrationVersion,r.supplierStateCode,r.placeOfSupplyCode]);
  if(keys.has(k))fail('Duplicate purchase applicability in this manifest.');keys.add(k);
  if(mode==='ACTIVATE_DRAFT'&&r.expectedRuleId!==null)fail('New policy rules cannot replace an existing rule.');
  if(r.placeOfSupplyCode!==null){
   const k=JSON.stringify([r.locationId,r.placeOfSupplyCode]);
   if(places.has(k)&&places.get(k)!==r.placeOfSupplyLabel)fail('Conflicting place of supply labels.');
   places.set(k,r.placeOfSupplyLabel);
  }
 }
 return {schemaVersion:1,targetHost:host,database,requestId:identifier(x.requestId),taxClassId:identifier(x.taxClassId),expectedClassVersion:version(x.expectedClassVersion),expectedPolicyRevision:version(x.expectedPolicyRevision),approvalRef:safeRef(x.approvalRef),mode,policyApproval,purchaseRules};
}
export function checkDraft(p){
 if(!p||p.active!==false||p.rounding_strategy_key!==null||p.legal_basis_ref!==null||p.verification_ref!==null)fail('Select an unverified saved tax draft.');
 const from=date(p.effective_from),to=nullable(p.effective_to,date);
 if(to!==null&&to<=from)fail('Review the tax draft validity interval.');
 const rates=[p.rate_bps,p.cgst_bps,p.sgst_bps,p.igst_bps];
 if(p.classification==='GST'){
  if(p.basis!=='INCLUSIVE'||!rates.every(n=>Number.isInteger(n)&&n>=0&&n<=10000)||rates[1]!==rates[2]||rates[1]+rates[2]!==rates[0]||rates[3]!==rates[0])fail('The saved GST draft requires complete verified inclusive rates.');
 }else if(p.classification!=='LAWFUL_NON_GST'||p.basis!==null||rates.some(n=>n!==null))fail('Select a complete GST or explicit lawful non-GST draft.');
 return {classification:p.classification,effective_from:from,effective_to:to,rate_bps:p.rate_bps,cgst_bps:p.cgst_bps,sgst_bps:p.sgst_bps,igst_bps:p.igst_bps,basis:p.basis};
}
export function checkRuleAgainstPolicy(r,p){
 if((p.classification==='LAWFUL_NON_GST')!==(r.supplyMode==='LAWFUL_NON_GST')||r.validFrom<p.effective_from||p.effective_to!==null&&(r.validTo===null||r.validTo>p.effective_to))fail('Purchase applicability must match the verified policy and its effective interval.');
}
const event='products.tax.provision';
const previewRollback=Symbol('preview');
export async function provision(db,m,hash,apply,verifiedTaxSnapshot){
 if(!digestPattern.test(hash))fail('Review the manifest digest.');
 try{return await db.transaction(async tx=>{
  const role=(await tx.raw("SELECT current_user AS effective_role, session_user AS login_role, current_database() AS db, pg_has_role('beaha_app','beaha_migrator','MEMBER') AS app_migrator, pg_has_role('beaha_app','beaha_operator','MEMBER') AS app_operator")).rows[0];
  if(role?.effective_role!=='beaha_migrator'||role.login_role!=='beaha_migrator'||role.db!==m.database||role.app_migrator!==false||role.app_operator!==false)fail('Use the authorized protected connection and exact approved database.');
  const guard=await tx('identity_security_guard').where({id:1}).forUpdate().first();
  if(!guard||guard.bootstrapped_at===null)fail('Complete the authorized database setup first.');
  const receipt=await tx('identity_audit').where({id:m.requestId}).first('event_key','target_kind','target_id','operation_key','correlation_digest');
  if(receipt){
   if(receipt.event_key!==event||receipt.target_kind!=='tax_class'||receipt.target_id!==m.taxClassId||receipt.operation_key!==m.requestId||receipt.correlation_digest!==hash)fail('This operation reference was already used with different approved details.');
   return 'ALREADY_APPLIED';
  }
  const c=await tx('products_tax_class').where({id:m.taxClassId}).forUpdate().first();
  if(!c||String(c.version)!==m.expectedClassVersion||!c.current_policy_id)fail('Tax class changed. Obtain a fresh reviewed manifest.');
  let p=await tx('products_tax_policy').where({id:c.current_policy_id,class_id:c.id}).select('*',tx.raw("to_char(effective_from,'YYYY-MM-DD') AS from_text"),tx.raw("to_char(effective_to,'YYYY-MM-DD') AS to_text")).forUpdate().first();
  if(!p||String(p.revision)!==m.expectedPolicyRevision)fail('Tax policy changed. Obtain a fresh reviewed manifest.');
  p={...p,effective_from:p.from_text,effective_to:p.to_text};
  if(m.mode==='ACTIVATE_DRAFT'){
   if(c.active||c.classification!=='UNCONFIGURED')fail('This class is already active. Use the separately reviewed replacement procedure.');
   const draft=checkDraft(p);
   const revision=BigInt(c.version)+1n;
   if(revision>maxVersion)fail('Tax class version limit reached.');
   const newPolicy={id:randomUUID(),class_id:c.id,revision:String(revision),...draft,rounding_strategy_key:m.policyApproval.strategyKey,legal_basis_ref:m.policyApproval.legalBasisRef,verification_ref:m.policyApproval.evidenceSha256,active:true};
   const next={...c,active:true,classification:draft.classification,current_policy_id:newPolicy.id,version:String(revision)};
   if(!verifiedTaxSnapshot(next,newPolicy,draft.effective_from))fail('The proposed policy does not satisfy the verified policy contract.');
   await tx('products_tax_policy').insert(newPolicy);
   if(await tx('products_tax_class').where({id:c.id,version:c.version}).update({active:true,classification:next.classification,current_policy_id:next.current_policy_id,version:next.version,updated_at:tx.fn.now()})!==1)fail('Tax class changed. Review the current version.');
   if(await tx('identity_security_guard').where({id:1}).update({policy_version:tx.raw('policy_version + 1')})!==1)fail('Security guard unavailable.');
   p=newPolicy;
  }else if(!verifiedTaxSnapshot(c,p,p.effective_from))fail('A current protected verified tax policy is required.');
  for(const r of m.purchaseRules){
   checkRuleAgainstPolicy(r,p);
   const location=await tx('locations_location').where({id:r.locationId,active:true}).forShare().first('id','registration_id');
   if(!location)fail('The approved receiving location is unavailable.');
   const reg=location.registration_id?await tx('locations_registration').where({id:location.registration_id,active:true}).forShare().first('id','version','gstin','state_code'):null;
   if((reg?.id??null)!==r.expectedRegistrationId||(reg?String(reg.version):null)!==r.expectedRegistrationVersion||location.registration_id&&!reg)fail('Receiving registration changed. Obtain a fresh reviewed manifest.');
   if(r.supplyMode!=='LAWFUL_NON_GST'&&(!reg?.gstin||!gstin.test(reg.gstin)||reg.gstin.slice(0,2)!==reg.state_code))fail('Verified receiving GST registration required.');
   const binding={tax_policy_id:p.id,location_id:location.id,registration_id:reg?.id??null,registration_version:reg?String(reg.version):null,supplier_state_code:r.supplierStateCode,place_of_supply_code:r.placeOfSupplyCode};
   const previous=await tx('products_verified_purchase_rule').where({...binding,active:true}).forUpdate().first('id');
   if((previous?.id??null)!==r.expectedRuleId)fail('Purchase applicability changed. Obtain a fresh reviewed manifest.');
   if(previous&&await tx('products_verified_purchase_rule').where({id:previous.id,active:true}).update({active:false})!==1)fail('Purchase applicability changed.');
   // Place labels must not conflict with other current rules at this location.
   if(r.placeOfSupplyCode!==null){
    const conflict=await tx('products_verified_purchase_rule as r').join('products_tax_policy as p','p.id','r.tax_policy_id').join('products_tax_class as c','c.id','p.class_id').where({'r.location_id':location.id,'r.registration_id':reg?.id??null,'r.registration_version':reg?String(reg.version):null,'r.place_of_supply_code':r.placeOfSupplyCode,'r.active':true,'p.active':true,'c.active':true}).whereRaw('c.current_policy_id=p.id').whereNot('r.place_of_supply_label',r.placeOfSupplyLabel).whereRaw("daterange(r.valid_from,r.valid_to,'[)') && daterange(?::date,?::date,'[)')",[r.validFrom,r.validTo]).first('r.id');
    if(conflict)fail('Conflicting approved place of supply label.');
   }
   await tx('products_verified_purchase_rule').insert({id:randomUUID(),...binding,tax_policy_revision:String(p.revision),place_of_supply_label:r.placeOfSupplyLabel,scope_kind:r.scopeKind,supply_mode:r.supplyMode,basis:r.basis,discount_treatment:r.discountTreatment,gross_rounding:r.grossRounding,tax_rounding:r.taxRounding,valid_from:r.validFrom,valid_to:r.validTo,verification_ref:r.evidenceSha256,legal_basis_ref:r.legalBasisRef,active:true});
  }
  const after=await tx('identity_security_guard').where({id:1}).first('policy_version');
  await tx('identity_audit').insert({id:m.requestId,actor_id:null,event_key:event,target_kind:'tax_class',target_id:c.id,operation_key:m.requestId,changed_fields:JSON.stringify({source:'protected_database_operator',approvalRef:m.approvalRef,mode:m.mode,policyRevision:String(p.revision),purchaseRuleCount:m.purchaseRules.length}),policy_version:String(after.policy_version),correlation_digest:hash});
  if(!apply)throw previewRollback;
  return 'APPLIED';
 });}catch(e){if(e===previewRollback)return 'PREVIEW_ROLLED_BACK';throw e;}
}
async function readInput(){
 if(process.stdin.isTTY)fail('Supply the reviewed manifest via a protected pipe.');
 const chunks=[];let bytes=0,raw;
 try{
  for await(const chunk of process.stdin){const b=Buffer.isBuffer(chunk)?chunk:Buffer.from(chunk);chunks.push(b);bytes+=b.length;if(bytes>65536)fail('Approved manifest exceeds 64 KiB.');}
  raw=Buffer.concat(chunks);
  const hash=createHash('sha256').update(raw).digest('hex');
  let x;try{x=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw));}catch{fail('Supply a valid approved JSON manifest.');}
  return {manifest:parseManifest(x),hash};
 }finally{raw?.fill(0);for(const chunk of chunks)chunk.fill(0);}
}
async function main(){
 const args=process.argv.slice(2);
 if(args.length>1||args.length===1&&args[0]!=='--preview'&&!/^--apply=[0-9a-f]{64}$/.test(args[0]))fail('Use --preview or --apply=<reviewed manifest SHA-256>.');
 const {requireNode24,requireDatabaseUrl,ConfigError}=await import('../dist/platform/config.js');
 requireNode24(process.versions.node);
 if(process.env.BEAHA_DATABASE_URL||process.env.BEAHA_OPERATOR_DATABASE_URL)fail('Use only the authorized migration database connection.');
 const connection=requireDatabaseUrl(process.env.BEAHA_MIGRATION_DATABASE_URL);
 const {manifest,hash}=await readInput(),url=new URL(connection);
 if(url.hostname!==manifest.targetHost||decodeURIComponent(url.pathname.slice(1))!==manifest.database)fail('The database connection does not match the reviewed manifest target.');
 const apply=Boolean(args[0]?.startsWith('--apply='));
 if(apply&&!timingSafeEqual(Buffer.from(args[0].slice(8),'hex'),Buffer.from(hash,'hex')))fail('The supplied manifest does not match the reviewed digest.');
 const {default:knex}=await import('knex');
 const {verifiedTaxSnapshot}=await import('../dist/modules/products/product-verified-tax.js');
 const db=knex({client:'pg',searchPath:['public'],connection:{connectionString:connection,lock_timeout:5000,statement_timeout:60000},pool:{min:0,max:1},acquireConnectionTimeout:10000});
 try{
  const v=await db.raw('SHOW server_version_num');
  if(!/^(17|18)[0-9]{4}$/.test(String(v.rows[0]?.server_version_num)))throw new ConfigError('Use the approved PostgreSQL 17+ database.');
  const outcome=await provision(db,manifest,hash,apply,verifiedTaxSnapshot);
  process.stdout.write(outcome+'\nManifest SHA-256: '+hash+'\n');
 }finally{await db.destroy();}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)main().catch(e=>{
 // Never print connection strings, SQL, raw manifest, evidence or identifiers.
 process.stderr.write(e instanceof ProvisionFault?e.message+'\n':'Provisioning could not be confirmed. Verify the protected target and retry the identical reviewed manifest to resolve its outcome.\n');
 process.exitCode=1;
});
