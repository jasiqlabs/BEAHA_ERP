import test from 'node:test';
import assert from 'node:assert/strict';
import {buildTaxReviewPacket,readyTaxDraft,emptyProposal} from '../src/modules/products/tax-review-packet.ts';
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const row={id:id(2),name:'Synthetic GST',classification:'UNCONFIGURED',active:false,version:'2',draft:{classification:'GST',effectiveFrom:'2026-12-01',effectiveTo:null,rateBps:1800,cgstBps:900,sgstBps:900,igstBps:1800,basis:'INCLUSIVE',revision:'2'},activationAvailable:false,allowedActions:['products.tax.view','products.tax.manage']};
const loc={id:id(3),type:'BRANCH',name:'Synthetic QA receiving',active:true,version:'1',address:null,registrationId:id(4),allowedActions:[]};
const registration={id:id(4),gstin:'10ABCDE1234F1Z5',legalName:'Synthetic QA',registeredAddress:'PRIVATE_ADDRESS_SENTINEL_NOT_IN_PACKET',stateCode:'10',active:true,version:'7'};
const rule={...emptyProposal,supplierStateCode:'10',placeOfSupplyCode:'10',placeOfSupplyLabel:'Bihar QA',scopeKind:'REGISTRATION',supplyMode:'INTRA_STATE',basis:'EXCLUSIVE',discountTreatment:'REDUCES_TAXABLE_VALUE',grossRounding:'EXACT_PAISE',taxRounding:'COMPONENT_HALF_UP',validFrom:'2026-12-01'};
const strategy='INCL_REDUCING_UP_CGST_UP';
test('review packet binds saved draft versions but never asserts verification or a database target',()=>{
 assert.equal(readyTaxDraft(row),true);
 const p=buildTaxReviewPacket(row,id(1),strategy,null,null,null);
 assert.equal(p.mode,'ACTIVATE_DRAFT');assert.equal(p.taxClassId,row.id);assert.equal(p.expectedClassVersion,row.version);assert.equal(p.expectedPolicyRevision,row.draft.revision);
 assert.equal(p.targetHost,'');assert.equal(p.database,'');assert.equal(p.approvalRef,'');assert.equal(p.policyApproval.evidenceSha256,'');assert.equal(p.policyApproval.legalBasisRef,'');
 assert.deepEqual(p.purchaseRules,[]);
 assert.throws(()=>buildTaxReviewPacket(row,id(1),'',null,null,null));
});
test('purchase packet uses authorized current location and registration, without exporting GSTIN or legal evidence',()=>{
 const p=buildTaxReviewPacket(row,id(1),strategy,rule,loc,registration),r=p.purchaseRules[0];
 assert.equal(r.locationId,loc.id);assert.equal(r.expectedRegistrationVersion,'7');assert.equal(r.expectedRegistrationId,registration.id);assert.equal(r.basis,'EXCLUSIVE');assert.equal(r.expectedRuleId,null);assert.equal(r.evidenceSha256,'');assert.equal(r.legalBasisRef,'');
 assert.equal(JSON.stringify(p).includes(registration.gstin),false);assert.equal(JSON.stringify(p).includes(registration.registeredAddress),false);
 for(const invalid of [{...rule,scopeKind:'LOCATION'},{...rule,supplyMode:'INTER_STATE'},{...rule,supplierStateCode:''},{...rule,taxRounding:''},{...rule,validFrom:'2026-11-30'},{...rule,validTo:'2026-12-01'}])
  assert.throws(()=>buildTaxReviewPacket(row,id(1),strategy,invalid,loc,registration));
 assert.throws(()=>buildTaxReviewPacket(row,id(1),strategy,rule,{...loc,registrationId:id(8)},registration));
 assert.throws(()=>buildTaxReviewPacket(row,id(1),strategy,rule,{...loc,active:false},registration));
 assert.throws(()=>buildTaxReviewPacket(row,id(1),strategy,rule,loc,{...registration,gstin:null}));
});
test('protected current policy can prepare rule only, and invalid drafts stay unconfigured',()=>{
 const active={...row,classification:'GST',active:true,version:'3',draft:{...row.draft,revision:'3'}};
 const p=buildTaxReviewPacket(active,id(1),'',rule,loc,registration);assert.equal(p.mode,'CONFIGURE_PURCHASE');assert.equal(p.policyApproval,null);
 assert.throws(()=>buildTaxReviewPacket(active,id(1),'',null,null,null));
 for(const patch of [{effectiveFrom:null},{basis:'EXCLUSIVE'},{rateBps:null},{cgstBps:800},{effectiveTo:'2026-12-01'},{classification:'UNCONFIGURED'}])assert.equal(readyTaxDraft({...row,draft:{...row.draft,...patch}}),false);
});
test('lawful non-GST is explicitly selected, not missing GST setup',()=>{
 const non={...row,draft:{...row.draft,classification:'LAWFUL_NON_GST',rateBps:null,cgstBps:null,sgstBps:null,igstBps:null,basis:null}};
 const nonRule={...rule,scopeKind:'LOCATION',supplyMode:'LAWFUL_NON_GST',supplierStateCode:'',placeOfSupplyCode:'',placeOfSupplyLabel:''};
 const p=buildTaxReviewPacket(non,id(1),strategy,nonRule,{...loc,registrationId:null},null);
 assert.equal(p.purchaseRules[0].expectedRegistrationId,null);
 assert.equal(p.purchaseRules[0].supplyMode,'LAWFUL_NON_GST');
 assert.throws(()=>buildTaxReviewPacket(non,id(1),strategy,rule,loc,registration));
});
