import test from 'node:test';
import assert from 'node:assert/strict';
import {parseManifest,checkDraft,checkRuleAgainstPolicy,provision,ProvisionFault} from '../scripts/provision-tax.mjs';
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const hash='a'.repeat(64);
const rule={locationId:id(3),expectedRegistrationId:id(4),expectedRegistrationVersion:'1',supplierStateCode:'10',placeOfSupplyCode:'10',placeOfSupplyLabel:'Bihar QA',scopeKind:'REGISTRATION',supplyMode:'INTRA_STATE',basis:'EXCLUSIVE',discountTreatment:'REDUCES_TAXABLE_VALUE',grossRounding:'EXACT_PAISE',taxRounding:'COMPONENT_HALF_UP',validFrom:'2026-12-01',validTo:null,legalBasisRef:'synthetic-reviewed-reference',evidenceSha256:hash,expectedRuleId:null};
const manifest={schemaVersion:1,targetHost:'localhost',database:'isolated_qa',requestId:id(1),taxClassId:id(2),expectedClassVersion:'2',expectedPolicyRevision:'2',approvalRef:'synthetic-reviewed-reference',mode:'ACTIVATE_DRAFT',policyApproval:{strategyKey:'INCL_REDUCING_UP_CGST_UP',legalBasisRef:'synthetic-reviewed-reference',evidenceSha256:hash},purchaseRules:[rule]};
const draft={id:id(5),class_id:id(2),revision:'2',classification:'GST',effective_from:'2026-12-01',effective_to:null,rate_bps:1800,cgst_bps:900,sgst_bps:900,igst_bps:1800,basis:'INCLUSIVE',rounding_strategy_key:null,legal_basis_ref:null,verification_ref:null,active:false};
test('only a complete exact reviewed manifest is accepted; no activation defaults',()=>{
 assert.deepEqual(parseManifest(manifest),manifest);
 for(const patch of [{targetHost:''},{database:''},{approvalRef:''},{expectedClassVersion:'0'},{expectedPolicyRevision:'9223372036854775808'},{schemaVersion:2},{unexpected:true},{policyApproval:null},{policyApproval:{...manifest.policyApproval,evidenceSha256:''}},{policyApproval:{...manifest.policyApproval,strategyKey:'AUTO'}},{purchaseRules:[rule,rule]}])
  assert.throws(()=>parseManifest({...manifest,...patch}),ProvisionFault);
});
test('purchase applicability requires explicit verified scope, exact dates and finite rounding',()=>{
 for(const patch of [{expectedRegistrationId:null},{expectedRegistrationVersion:null},{supplierStateCode:'1'},{placeOfSupplyLabel:null},{supplyMode:'INTER_STATE'},{scopeKind:'LOCATION'},{basis:'AUTO'},{grossRounding:'AUTO'},{taxRounding:'AUTO'},{discountTreatment:'AUTO'},{validFrom:'2026-02-30'},{validTo:'2026-12-01'},{evidenceSha256:''},{expectedRuleId:id(9)}])
  assert.throws(()=>parseManifest({...manifest,purchaseRules:[{...rule,...patch}]}),ProvisionFault);
 const inter={...rule,supplierStateCode:'29',supplyMode:'INTER_STATE'};
 assert.equal(parseManifest({...manifest,purchaseRules:[inter]}).purchaseRules[0].supplyMode,'INTER_STATE');
 const active={...manifest,mode:'CONFIGURE_PURCHASE',policyApproval:null,purchaseRules:[{...rule,expectedRuleId:id(9)}]};
 assert.equal(parseManifest(active).purchaseRules[0].expectedRuleId,id(9));
 assert.throws(()=>parseManifest({...active,purchaseRules:[]}),ProvisionFault);
});
test('saved draft must be complete and lawful non-GST is explicit, not absent GST',()=>{
 assert.equal(checkDraft(draft).rate_bps,1800);
 for(const patch of [{classification:'UNCONFIGURED'},{active:true},{effective_from:null},{cgst_bps:800},{sgst_bps:800},{igst_bps:1200},{basis:'EXCLUSIVE'},{rate_bps:null},{verification_ref:'not a draft'}])
  assert.throws(()=>checkDraft({...draft,...patch}),ProvisionFault);
 const non={...draft,classification:'LAWFUL_NON_GST',basis:null,rate_bps:null,cgst_bps:null,sgst_bps:null,igst_bps:null};
 assert.equal(checkDraft(non).classification,'LAWFUL_NON_GST');
 assert.throws(()=>checkDraft({...non,rate_bps:0}),ProvisionFault);
});
test('rule date interval and classification must match protected policy',()=>{
 checkRuleAgainstPolicy(rule,draft);
 assert.throws(()=>checkRuleAgainstPolicy({...rule,validFrom:'2026-11-30'},draft),ProvisionFault);
 assert.throws(()=>checkRuleAgainstPolicy(rule,{...draft,effective_to:'2027-01-01'}),ProvisionFault);
 assert.throws(()=>checkRuleAgainstPolicy({...rule,supplyMode:'LAWFUL_NON_GST'},draft),ProvisionFault);
 assert.throws(()=>checkRuleAgainstPolicy(rule,{...draft,classification:'LAWFUL_NON_GST'}),ProvisionFault);
});
test('non-migrator or wrong database stops before any table access',async()=>{
 for(const row of [{effective_role:'beaha_app',login_role:'beaha_app',db:'isolated_qa',app_migrator:false,app_operator:false},{effective_role:'beaha_migrator',login_role:'other',db:'isolated_qa',app_migrator:false,app_operator:false},{effective_role:'beaha_migrator',login_role:'beaha_migrator',db:'other',app_migrator:false,app_operator:false},{effective_role:'beaha_migrator',login_role:'beaha_migrator',db:'isolated_qa',app_migrator:true,app_operator:false}]){
  let calls=0;const tx=()=>{calls++;throw Error('unexpected table access');};tx.raw=async()=>({rows:[row]});
  await assert.rejects(provision({transaction:fn=>fn(tx)},parseManifest(manifest),hash,true,()=>{throw Error('unexpected');}),ProvisionFault);
  assert.equal(calls,0);
 }
});
test('committed request identity resolves retry, changed digest cannot be replayed',async()=>{
 const row={effective_role:'beaha_migrator',login_role:'beaha_migrator',db:'isolated_qa',app_migrator:false,app_operator:false};
 const tables=[];const tx=name=>{tables.push(name);const chain={where:()=>chain,forUpdate:()=>chain,first:async()=>name==='identity_security_guard'?{bootstrapped_at:'2026-12-01'}:{event_key:'products.tax.provision',target_kind:'tax_class',target_id:id(2),operation_key:id(1),correlation_digest:hash}};return chain;};
 tx.raw=async()=>({rows:[row]});const db={transaction:fn=>fn(tx)};
 assert.equal(await provision(db,parseManifest(manifest),hash,true,()=>{throw Error('unexpected');}),'ALREADY_APPLIED');
 assert.deepEqual(tables,['identity_security_guard','identity_audit']);
 await assert.rejects(provision(db,parseManifest(manifest),'b'.repeat(64),true,()=>{throw Error('unexpected');}),ProvisionFault);
});
