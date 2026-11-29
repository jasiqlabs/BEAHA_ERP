import test from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
const url=new URL('../src/modules/sales/sales-estimate-price.ts',import.meta.url).href;
const symbol=Symbol.for('beaha-estimate-snapshot-fixture');
const stub=`const f=()=>globalThis[Symbol.for('beaha-estimate-snapshot-fixture')];
export class ApiFault extends Error{constructor(status,safe){super(safe.message);this.status=status;this.safe=safe;}}
export class SalesInputError extends Error{};export class SalePlaceRequired extends Error{};export class SalesMoneyError extends Error{};
export function denied(){return new ApiFault(403,{code:'ACCESS_DENIED',message:'Denied'});}
export function invalid(field,message){return new ApiFault(422,{field,message});}
export function requireActions(a,...keys){if(keys.some(k=>!a.actions.includes(k)))throw denied();}
export function requireAdminKeys(){return {operation:Buffer.alloc(32,9)};}
export async function estimatePricingLocation(){return f().branch;}
export async function customerSnapshot(){return f().customer;}
export async function prepareEstimatePriceLines(){return f().priced;}
export function parseSaleQuote(x){return {...x,lines:x.lines.map(l=>({...l,serialUnitRefs:[]}))};}
export async function quoteEstimateDiscount(){return f().discount;}
export function unconfiguredQuote(lines,d){return {lines,grossMinor:d.totalGrossMinor,discountMinor:d.totalDiscountMinor,netInclusiveMinor:d.totalNetInclusiveMinor};}
export async function resolveVerifiedEstimatePricing(){const x=f();return x.configured?{factsDigest:'fixture-legal',placeOfSupplyCode:'27',placeOptions:[{code:'27',label:'Local'}],calculate:()=>x.amounts}:null;}`;
const deps=new Set(['../identity/public.ts','../locations/public.ts','../customers/public.ts','../products/public.ts','../discounts/public.ts','../../platform/http-fault.ts','./sales-quote-input.ts','./sales-unconfigured-quote.ts','./sales-verified-policy.ts','./sales-place-choice.ts','./sales-money-reconcile.ts']);
const hook=registerHooks({resolve(specifier,context,next){return context.parentURL===url&&deps.has(specifier)?{url:'data:text/javascript,'+encodeURIComponent(stub),shortCircuit:true}:next(specifier,context);}});
const {priceQuote,verifyEstimatePriceQuote,verifyEstimatePriceSnapshot}=await import(url);hook.deregister();
const id=n=>'10000000-0000-4000-8000-'+String(n).padStart(12,'0');
const input={branchId:id(1),customerId:id(2),date:'2026-11-29',notes:'  Fixture note  ',lines:[{lineKey:'one',skuId:id(3),unitId:id(4),qty:'2'}]};
const actor={user:{id:id(5)},role:{id:id(6)},actions:['estimates.create','customers.lookup','products.pricing.view']};
const tx={async raw(){return {rows:[{business_date:'2026-11-29'}]};}};
function fixture(){const v={configured:true,branch:{id:id(1),name:'Branch A',registration:{id:id(7),version:'2'}},customer:{id:id(2),name:'Synthetic Customer',mobile:'+910000000000',address:null,version:'1'},priced:[{skuId:id(3),skuName:'Synthetic item',itemCode:'SKU-1',hsn:'1234',unitLabel:'Piece',baseQty:'2',unitPriceMinor:'10000',minimumPriceMinor:'5000',skuVersion:'2',familyVersion:'3',priceVersion:'4',numerator:'1',denominator:'1'}],discount:{status:'OK',lines:[{lineKey:'one',grossMinor:'20000',itemDiscountMinor:'0',billDiscountMinor:'0',netInclusiveMinor:'20000'}],totalGrossMinor:'20000',totalDiscountMinor:'0',totalNetInclusiveMinor:'20000',revisionFingerprint:'fixture-discount'},amounts:{money:[{basis:'INCLUSIVE',taxableMinor:'16949',postTaxDiscountMinor:'0',cgstMinor:'1526',sgstMinor:'1525',igstMinor:'0',linePayableMinor:'20000'}],totals:{payableMinor:'20000'},policySnapshot:{strategyKey:'fixture-policy'},lineTaxSnapshots:[{revision:'2'}]}};globalThis[symbol]=v;return v;}
test('BE15 snapshot uses same verified owner facts and never leaks private snapshot or minimum price through quote',async()=>{
 const v=fixture(),q=await priceQuote(actor,'ESTIMATE','estimates.create',input,tx,{});
 assert.equal(q.status,'REVIEWED');assert.equal(q.payableMinor,'20000');assert.ok(!Object.hasOwn(q,'snapshot'));assert.ok(!JSON.stringify(q).includes(v.customer.mobile));
 const saved=await verifyEstimatePriceSnapshot(actor,'estimates.create',input,q.fingerprint,tx,{});
 assert.deepEqual(saved.quote,q);assert.equal(saved.snapshot.customer.name,v.customer.name);assert.equal(saved.snapshot.customer.version,'1');assert.equal(saved.snapshot.branch.id,input.branchId);assert.equal(saved.snapshot.input.notes,'Fixture note');assert.equal(saved.snapshot.lines[0].skuId,input.lines[0].skuId);assert.equal(saved.snapshot.lines[0].unitId,input.lines[0].unitId);assert.equal(saved.snapshot.lines[0].rate.priceVersion,'4');assert.equal(saved.snapshot.lines[0].numerator,'1');assert.equal(saved.snapshot.lines[0].tax.revision,'2');assert.equal(saved.snapshot.policy.strategyKey,'fixture-policy');assert.equal(saved.snapshot.lines[0].discount.revisionFingerprint,'fixture-discount');assert.ok(!JSON.stringify(saved.snapshot).includes('minimumPriceMinor'));
 assert.deepEqual(await verifyEstimatePriceQuote(actor,'estimates.create',input,q.fingerprint,tx,{}),q);
});
test('BE15 stale owner facts or missing verified policy cannot return persistence snapshot',async()=>{
 const v=fixture(),q=await priceQuote(actor,'ESTIMATE','estimates.create',input,tx,{});v.customer.version='2';
 await assert.rejects(verifyEstimatePriceSnapshot(actor,'estimates.create',input,q.fingerprint,tx,{}),e=>e.safe?.code==='ESTIMATE_REVIEW_REQUIRED');
 v.customer.version='1';v.configured=false;
 const unconfigured=await priceQuote(actor,'ESTIMATE','estimates.create',input,tx,{});assert.equal(unconfigured.status,'CONFIG_REQUIRED');assert.ok(!Object.hasOwn(unconfigured,'snapshot'));assert.ok(!Object.hasOwn(unconfigured,'fingerprint'));
 await assert.rejects(verifyEstimatePriceSnapshot(actor,'estimates.create',input,q.fingerprint,tx,{}),e=>e.safe?.code==='ESTIMATE_REVIEW_REQUIRED');
});
