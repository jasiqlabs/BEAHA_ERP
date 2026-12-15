import test from 'node:test';
import assert from 'node:assert/strict';
import {reconcileVerifiedQuote,calculatePurchaseLine} from '../src/modules/purchases/purchase-quote-policy.ts';
import {verifiedPurchaseRule,purchaseGstSetupBlocker} from '../src/modules/products/product-purchase-policy.ts';
// Synthetic verified result only: tests reconciliation, not statutory calculation or activation.
const line={lineRef:'fixture-line',classification:'GST',policyRef:'fixture-policy',policyVersion:'1',taxableMinor:'1123662',taxMinor:'202260',payableMinor:'1325922',components:[{label:'Component A',amountMinor:'101130'},{label:'Component B',amountMinor:'101130'}]};
const policy={state:'VERIFIED',scope:'REGISTRATION',policySnapshot:{fixture:true},lines:[line]};
test('supplier invoice remains exact paise; partial payment reconciles',()=>assert.deepEqual(reconcileVerifiedQuote(['fixture-line'],policy,['500000']),{payableMinor:'1325922',paidMinor:'500000',outstandingMinor:'825922',taxMinor:'202260'}));
test('reject excess payment, inconsistent taxes, missing or mismatched line',()=>{assert.throws(()=>reconcileVerifiedQuote(['fixture-line'],policy,['1325923']),/Payment exceeds/);assert.throws(()=>reconcileVerifiedQuote(['fixture-line'],{...policy,lines:[{...line,taxMinor:'202261'}]},[]),/do not reconcile/);assert.throws(()=>reconcileVerifiedQuote(['other'],policy,[]),/current purchase lines/);assert.throws(()=>reconcileVerifiedQuote(['fixture-line'],policy,['0']),/positive payment/);});
test('unpaid purchase and exact lawful synthetic no-tax result',()=>{const q={...policy,scope:'LOCATION',lines:[{...line,classification:'LAWFUL_NON_GST',taxableMinor:'12345',taxMinor:'0',payableMinor:'12345',components:[]}]};assert.deepEqual(reconcileVerifiedQuote(['fixture-line'],q,[]),{payableMinor:'12345',paidMinor:'0',outstandingMinor:'12345',taxMinor:'0'});});

const arithmeticLine={lineRef:'fixture-line',qty:'1',unitCostMinor:'1699900',discountMinor:'373978',policyRef:'fixture-policy',policyVersion:'1',tax:{classification:'GST',supply:'INTRA_STATE',rateBps:1800,cgstBps:900,sgstBps:900,igstBps:0}};
const candidate={basis:'INCLUSIVE',discountTreatment:'REDUCES_TAXABLE_VALUE',grossRounding:'EXACT_PAISE',taxRounding:'COMPONENT_HALF_UP'};
test('purchase arithmetic matches provided supplier amount with explicit component rounding; no retail rounding',()=>{
 const l=calculatePurchaseLine(arithmeticLine,candidate);
 assert.equal(l.payableMinor,'1325922');assert.equal(l.taxableMinor,'1123662');assert.equal(l.taxMinor,'202260');
 assert.deepEqual(l.components,[{label:'CGST',amountMinor:'101130'},{label:'SGST',amountMinor:'101130'}]);
 assert.equal(reconcileVerifiedQuote([l.lineRef],{state:'VERIFIED',scope:'REGISTRATION',policySnapshot:{fixture:true},lines:[l]},['500000']).outstandingMinor,'825922');
 const total=calculatePurchaseLine(arithmeticLine,{...candidate,taxRounding:'TOTAL_HALF_UP_CGST_FIRST'});assert.equal(total.payableMinor,l.payableMinor);assert.equal(total.taxMinor,'202259');
});
test('purchase exclusive/interstate and lawful non-GST candidates use exact entered cost, not sale price',()=>{
 const l=calculatePurchaseLine({...arithmeticLine,qty:'2',unitCostMinor:'10001',discountMinor:'2',tax:{classification:'GST',supply:'INTER_STATE',rateBps:1800,cgstBps:0,sgstBps:0,igstBps:1800}},{...candidate,basis:'EXCLUSIVE'});
 assert.equal(l.taxableMinor,'20000');assert.equal(l.taxMinor,'3600');assert.equal(l.payableMinor,'23600');
 const n=calculatePurchaseLine({...arithmeticLine,qty:'0.125',unitCostMinor:'10000',discountMinor:'0',tax:{classification:'LAWFUL_NON_GST'}},candidate);assert.equal(n.payableMinor,'1250');assert.deepEqual(n.components,[]);
});
test('purchase arithmetic requires explicit strategy, preserves fractional quantity and rejects inconsistent/overflowing amounts',()=>{
 const fractional={...arithmeticLine,qty:'0.5',unitCostMinor:'1',discountMinor:'0',tax:{classification:'LAWFUL_NON_GST'}};
 assert.throws(()=>calculatePurchaseLine(fractional,candidate));assert.equal(calculatePurchaseLine(fractional,{...candidate,grossRounding:'HALF_UP_PAISE'}).payableMinor,'1');
 for(const x of [null,{...candidate,taxRounding:'AUTO'},{...candidate,discountTreatment:'NON_REDUCING_POST_TAX'}])assert.throws(()=>calculatePurchaseLine(arithmeticLine,x));
 for(const x of [{...arithmeticLine,discountMinor:'1699901'},{...arithmeticLine,qty:'2',unitCostMinor:'9223372036854775807'},{...arithmeticLine,tax:{...arithmeticLine.tax,igstBps:1800}},{...arithmeticLine,policyVersion:'0'}])assert.throws(()=>calculatePurchaseLine(x,candidate));
});
test('total component tie is explicit and components reconcile exactly',()=>{
 const line={...arithmeticLine,qty:'1',unitCostMinor:'7',discountMinor:'0',tax:{classification:'GST',supply:'INTRA_STATE',rateBps:2000,cgstBps:1000,sgstBps:1000,igstBps:0}};
 for(const [key,expected] of [['TOTAL_HALF_UP_CGST_FIRST',['1','0']],['TOTAL_HALF_UP_SGST_FIRST',['0','1']]]){
  const l=calculatePurchaseLine(line,{...candidate,taxRounding:key});assert.deepEqual(l.components.map(c=>c.amountMinor),expected);assert.equal(l.payableMinor,'7');assert.equal(l.taxMinor,'1');
 }
});

test('protected purchase rule must match current location, registration, shared policy and invoice facts',()=>{
 const id=n=>'10000000-0000-4000-8000-'+String(n).padStart(12,'0');
 const tax={policyId:id(1),classId:id(2),classVersion:'1',revision:'1',classification:'GST',basis:'INCLUSIVE',rateBps:1800,cgstBps:900,sgstBps:900,igstBps:1800,strategyKey:'INCL_REDUCING_UP_CGST_UP',effectiveFrom:'2026-01-01',effectiveTo:null};
 const ctx={location:{id:id(3),registration:{id:id(4),version:'1',gstin:'27ABCDE1234F1Z5',legalName:'Fixture',stateCode:'27'}},supplierRegistrationDisplay:'27ABCDE1234F1Z5',placeOfSupplyCode:'27'};
 const rule={id:id(5),tax_policy_id:id(1),tax_policy_revision:'1',location_id:id(3),registration_id:id(4),registration_version:'1',supplier_state_code:'27',place_of_supply_code:'27',place_of_supply_label:'Fixture state',scope_kind:'REGISTRATION',supply_mode:'INTRA_STATE',basis:'INCLUSIVE',discount_treatment:'REDUCES_TAXABLE_VALUE',gross_rounding:'EXACT_PAISE',tax_rounding:'COMPONENT_HALF_UP',verification_ref:'a'.repeat(64),legal_basis_ref:'Synthetic verification only'};
 const v=verifiedPurchaseRule(rule,tax,ctx);assert.equal(v.ruleRef,id(5));assert.deepEqual(v.tax,arithmeticLine.tax);assert.deepEqual(v.strategy,candidate);
 assert.equal(calculatePurchaseLine(arithmeticLine,v.strategy).payableMinor,'1325922');
 for(const patch of [{location_id:id(7)},{registration_version:'2'},{tax_policy_revision:'2'},{supplier_state_code:'29'},{place_of_supply_code:'29'},{supply_mode:'INTER_STATE'},{verification_ref:'unverified'},{legal_basis_ref:''},{tax_rounding:'AUTO'}])assert.equal(verifiedPurchaseRule({...rule,...patch},tax,ctx),null);
 assert.equal(verifiedPurchaseRule(undefined,tax,ctx),null);assert.equal(verifiedPurchaseRule(rule,tax,{...ctx,supplierRegistrationDisplay:null}),null);
 const interstate=verifiedPurchaseRule({...rule,supplier_state_code:'29',supply_mode:'INTER_STATE'},tax,{...ctx,supplierRegistrationDisplay:'29ABCDE1234F1Z5'});assert.equal(interstate.tax.igstBps,1800);assert.equal(interstate.tax.cgstBps,0);
 const nonGst={...tax,classification:'LAWFUL_NON_GST'},unregistered={location:{id:id(3),registration:null},supplierRegistrationDisplay:null,placeOfSupplyCode:null};assert.equal(verifiedPurchaseRule(rule,nonGst,ctx),null);
 assert.deepEqual(verifiedPurchaseRule({...rule,registration_id:null,registration_version:null,supplier_state_code:null,place_of_supply_code:null,scope_kind:'LOCATION',supply_mode:'LAWFUL_NON_GST'},nonGst,unregistered).tax,{classification:'LAWFUL_NON_GST'});
});

test('GST purchase setup diagnoses missing registration and invoice facts without exposing identifiers',()=>{
 const reg={id:'synthetic-id',version:'1',gstin:'27ABCDE1234F1Z5',legalName:'Fixture',stateCode:'27'};
 const ctx={location:{id:'synthetic-location',registration:reg},supplierRegistrationDisplay:'29ABCDE1234F1Z5',placeOfSupplyCode:'27'};
 assert.equal(purchaseGstSetupBlocker(ctx),null);
 for(const registration of [null,{...reg,gstin:null},{...reg,stateCode:'29'}])assert.match(purchaseGstSetupBlocker({...ctx,location:{...ctx.location,registration}}),/receiving branch or warehouse/);
 for(const patch of [{supplierRegistrationDisplay:null},{placeOfSupplyCode:null},{supplierRegistrationDisplay:'invalid'},{placeOfSupplyCode:'abc'}])assert.match(purchaseGstSetupBlocker({...ctx,...patch}),/Supplier GSTIN and place of supply/);
 assert.equal(purchaseGstSetupBlocker({...ctx,supplierRegistrationDisplay:null}).includes(reg.gstin),false);
});
