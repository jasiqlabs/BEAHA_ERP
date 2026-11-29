import test from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {ApiFault} from '../src/platform/http-fault.ts';
import {calculateInclusiveRetail} from '../src/modules/sales/sales-inclusive-calculation.ts';
const url=new URL('../src/modules/sales/sales-checkout-core.ts',import.meta.url).href,faultUrl=new URL('../src/platform/http-fault.ts',import.meta.url).href,sym='beaha-checkout-core';
const stub=`import {ApiFault} from ${JSON.stringify(faultUrl)};
const f=()=>globalThis[Symbol.for(${JSON.stringify(sym)})];
const hit=x=>f().calls.push(x);
export function requireActions(a,...ks){if(ks.some(k=>!a.actions.includes(k)))throw denied();}
export const denied=()=>new ApiFault(403,{code:'DENIED',message:'Denied'}),stale=()=>new ApiFault(409,{code:'STALE',message:'Stale'});
export const requireAdminKeys=()=>({operation:Buffer.alloc(32,1)});
export async function saleQuoteLocation(){hit('location');return f().seller;}
export async function saleCompletionLocation(){hit('location');return f().seller;}
export async function lockSaleOperation(){hit('operation');return f().replay?{kind:'REPLAY',result:f().replay}:{kind:'NEW'};}
export async function customerSnapshot(){hit('customer');return f().customer;}
export async function prepareSalePriceLines(){hit('products');return f().priced;}
export async function quoteSaleDiscount(a,b,s,t,complete){hit(complete?'discount-lock':'discount-read');return f().discount;}
export async function consumeSaleCoupon(){hit('coupon-post');}
export async function getBalance(){hit('wallet-read');return {balanceMinor:'9000'};}
export async function debitForSale(){hit('wallet-post');}
export async function reviewSaleDelivery(){hit('delivery-read');return f().delivery;}
export async function prepareForSale(){hit('delivery-lock');return {saleRef:'test'};}
export function saleDeliveryPreparationFacts(){return f().delivery;}
export async function createForSale(){hit('delivery-post');if(f().bookingFail)throw Error('Booking failure');}
export async function reviewSaleStock(){hit('stock-read');return f().stock;}
export async function lockSaleStockForCompletion(){hit('stock-lock');if(f().stockFail)throw Error('Stock unavailable');return {facts:f().stock,post:async()=>{hit('stock-post');}};}
export async function lockSaleDocumentWriter(){hit('series-lock');return {counter:'100',write:async x=>{hit('invoice-post');f().written=x;}};}
export async function saleOperationStatus(){hit('status');return {state:'CONFIRMED',invoiceDisplay:'TEST/100',deliveryOutcome:'CONFIRMED'};}
`;
const boundaries=new Set(['../identity/public.ts','../locations/public.ts','../customers/public.ts','../products/public.ts','../discounts/public.ts','../inventory/public.ts','../wallet/public.ts','../delivery/public.ts','./sales-operation.ts','./sales-document-store.ts']);
const hook=registerHooks({resolve(specifier,context,next){return context.parentURL===url&&boundaries.has(specifier)?{url:'data:text/javascript,'+encodeURIComponent(stub),shortCircuit:true}:next(specifier,context);}});
const {reviewWithVerifiedPolicy,completeWithVerifiedPolicy,verifyReviewedSaleForFinance}=await import(url);hook.deregister();
const id=n=>`10000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const actor={user:{id:id(1)},role:{id:id(2)},actions:['sales.pos.view','sales.pos.quote','sales.pos.complete','products.pricing.view','customers.lookup','sales.pos.payment_record']};
const input={branchId:id(3),customerId:id(4),lines:[{lineKey:'one',skuId:id(5),unitId:id(6),qty:'1',serialUnitRefs:[]}],couponCode:'TEST',deliveryRequired:true,deliveryDetails:{typeId:id(8),date:'2026-11-28',address:'Synthetic address'},payments:[{mode:'CASH',amountMinor:'1000'},{mode:'WALLET',amountMinor:'2000'}]};
const series={branchId:id(3),registrationId:id(9),registrationVersion:'1',financialYearKey:'TEST',classification:'GST',seriesRef:id(10),seriesKey:'TEST',prefix:'TEST/',seriesVersion:'1',bindingVersion:'1',documentPolicyRef:'test-policy',templateRevision:'test-template'};
const priced={skuId:id(5),skuVersion:'1',familyVersion:'1',numerator:'1',denominator:'1',baseQty:'1',priceVersion:'1',taxClassId:id(11),unitPriceMinor:'11800',skuName:'Synthetic item',unitLabel:'Piece',kind:'GOODS',serialized:false};
const tax={classification:'GST',supply:'INTRA_STATE',totalBps:1800,cgstBps:900,sgstBps:900,igstBps:0};
const policy={discountTreatment:'REDUCES_TAXABLE_VALUE',paiseTie:'UP',componentTie:'CGST_FIRST',rupeeTie:'UP'};
const discount={status:'OK',lines:[{lineKey:'one',grossMinor:'11800',itemDiscountMinor:'1180',billDiscountMinor:'0',netInclusiveMinor:'10620'}],totalGrossMinor:'11800',totalDiscountMinor:'1180',totalNetInclusiveMinor:'10620',couponRef:id(12),couponRuleRevision:'1',couponDiscountMinor:'1180',revisionFingerprint:'b'.repeat(64)};
function fixture(patch={}){const f={calls:[],seller:{id:input.branchId,active:true,registration:{id:series.registrationId,version:'1'}},customer:{id:input.customerId,name:'Synthetic',mobile:'+916000000001',version:'1'},priced:[priced],discount,stock:{balances:[{skuId:id(5),version:'1'}],units:[]},delivery:{typeName:'Synthetic delivery',typeVersion:'1'},...patch};globalThis[Symbol.for(sym)]=f;const tx={raw:async()=>({rows:[{business_date:'2026-11-28'}]})};const resolve=async()=>{f.calls.push('legal');return f.noLegal?null:{series,factsDigest:'a'.repeat(64),allowUnpaid:false,placeOfSupplyCode:'27',placeOptions:[{code:'27',label:'Synthetic seller state'}],calculate:(_priced,discount)=>({...calculateInclusiveRetail(discount.lines.map(l=>({lineKey:l.lineKey,grossMinor:l.grossMinor,itemDiscountMinor:l.itemDiscountMinor,billDiscountMinor:l.billDiscountMinor,tax})),policy),lineTaxSnapshots:[{version:'1'}],policySnapshot:{strategy:'synthetic-test-only'}}),format:(counter,payments)=>({invoiceDisplay:'TEST/'+counter,receipts:payments.map((_,i)=>({display:'TEST-R'+(i+1),templateRevision:'test'}))})};};return {f,tx,resolve};}
const key=id(7),env={};
test('actual core review makes no mutations; verified completion calls every owner in approved order',async()=>{const {f,tx,resolve}=fixture();const q=await reviewWithVerifiedPolicy(tx,actor,input,env,resolve);assert.equal(q.payableMinor,'10600');assert.equal(q.outstandingMinor,'7600');assert.deepEqual(f.calls,['location','customer','products','legal','delivery-read','discount-read','wallet-read','stock-read']);f.calls.length=0;f.stock={...f.stock,balances:[{skuId:id(5),version:'2'}]};const r=await completeWithVerifiedPolicy(tx,actor,{quoteInput:input,requestKey:key,reviewedFingerprint:q.fingerprint},env,resolve);assert.equal(r.state,'CONFIRMED');assert.deepEqual(f.calls,['location','operation','customer','products','legal','delivery-lock','discount-lock','coupon-post','wallet-post','stock-lock','stock-post','series-lock','invoice-post','delivery-post','status']);assert.equal(f.written.payableMinor,'10600');assert.equal(f.written.money[0].taxableMinor,'9000');assert.equal(f.written.money[0].cgstMinor,'810');assert.equal(f.written.money[0].sgstMinor,'810');assert.equal(f.written.receipts.length,2);});
test('missing protected policy, stale quote, unavailable stock and failed booking never return success',async()=>{const {f,tx,resolve}=fixture();const q=await reviewWithVerifiedPolicy(tx,actor,input,env,resolve),raw={quoteInput:input,requestKey:key,reviewedFingerprint:q.fingerprint};for(const patch of [{noLegal:true},{priced:[{...priced,priceVersion:'2'}]},{stockFail:true},{bookingFail:true}]){const z=fixture(patch);await assert.rejects(completeWithVerifiedPolicy(z.tx,actor,raw,env,z.resolve));if(!patch.bookingFail)assert.equal(z.f.calls.includes('invoice-post'),false);assert.equal(z.f.calls.includes('status'),false);if(patch.noLegal)assert.equal(z.f.calls.includes('coupon-post'),false);}});
test('expired new review fails before downstream owners, while committed replay returns original even after expiry',async()=>{const raw={quoteInput:input,requestKey:key,reviewedFingerprint:'v1.1000.'+'a'.repeat(64)};let z=fixture();await assert.rejects(completeWithVerifiedPolicy(z.tx,actor,raw,env,z.resolve));assert.deepEqual(z.f.calls,['location','operation']);z=fixture({replay:{state:'CONFIRMED',invoiceDisplay:'TEST/100'}});assert.equal((await completeWithVerifiedPolicy(z.tx,actor,raw,env,z.resolve)).invoiceDisplay,'TEST/100');assert.deepEqual(z.f.calls,['location','operation']);});

test('unverified policy keeps readable cart without a token or mutation',async()=>{const {f,tx,resolve}=fixture({noLegal:true});const q=await reviewWithVerifiedPolicy(tx,actor,input,env,resolve);assert.equal(q.status,'CONFIG_REQUIRED');assert.equal(q.netInclusiveMinor,'10620');assert.equal('fingerprint' in q,false);assert.deepEqual(f.calls,['location','customer','products','legal','delivery-read','discount-read','wallet-read','stock-read']);});


test('finance receiving contract revalidates signed quote and never reserves or posts anything',async()=>{const {f,tx,resolve}=fixture(),q=await reviewWithVerifiedPolicy(tx,actor,input,env,resolve);f.calls.length=0;const facts=await verifyReviewedSaleForFinance(tx,actor,input,q.fingerprint,env,resolve);assert.equal(facts.payableMinor,'10600');assert.equal(facts.proposedOrdinaryMinor,q.paidMinor);assert.equal(facts.branchId,input.branchId);assert.equal(facts.customerId,input.customerId);assert.deepEqual(facts.identityFacts,{customerMobile:'+916000000001',serializedDevices:[]});assert.match(facts.quoteDigest,/^[0-9a-f]{64}$/);assert.equal(facts.expiresAt,Date.parse(q.expiresAt));assert.deepEqual(f.calls,['location','customer','products','legal','delivery-read','discount-read','wallet-read','stock-read']);const z=fixture({priced:[{...priced,priceVersion:'2'}]});assert.equal(await verifyReviewedSaleForFinance(z.tx,actor,input,q.fingerprint,env,z.resolve),null);const w=fixture();await assert.rejects(verifyReviewedSaleForFinance(w.tx,{...actor,actions:actor.actions.filter(k=>k!=='sales.pos.payment_record')},input,q.fingerprint,env,w.resolve));assert.equal(w.f.calls.length,0);assert.equal(await verifyReviewedSaleForFinance(w.tx,actor,input,'v1.1000.'+'a'.repeat(64),env,w.resolve),null);assert.equal(w.f.calls.length,0);});
