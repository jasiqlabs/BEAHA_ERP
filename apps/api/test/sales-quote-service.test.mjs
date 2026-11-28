import test from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {ApiFault} from '../src/platform/http-fault.ts';
// Test-only owner boundary adapter. Execute the actual SalesQuoteService and DTO;
// no production fixture, real DB/HTTP/auth or concurrency claim.
const serviceUrl=new URL('../src/modules/sales/sales-quote-service.ts',import.meta.url).href;
const faultUrl=new URL('../src/platform/http-fault.ts',import.meta.url).href;
const fixtureKey='beaha-sales-quote-test';
const source=`import {ApiFault} from ${JSON.stringify(faultUrl)};
const f=()=>globalThis[Symbol.for(${JSON.stringify(fixtureKey)})];
export const denied=()=>new ApiFault(403,{code:'ACCESS_DENIED',message:'Access denied.'});
export const invalid=(field,message)=>new ApiFault(422,{code:'VALIDATION',field,message});
export function requireActions(a,...actions){if(actions.some(x=>!a.actions.includes(x)))throw denied();}
export async function resolveScope(){f().calls.push('scope');return f().scope;}
export async function customerSnapshot(){f().calls.push('customer');}
export async function prepareSalePriceLines(){f().calls.push('price');return f().priced;}
export async function saleTaxReadiness(){f().calls.push('tax');return {status:'CONFIG_REQUIRED'};}
export async function reviewSaleDelivery(){f().calls.push('delivery');}
export async function quoteSaleDiscount(){f().calls.push('discount');return f().discount;}
export async function getBalance(){f().calls.push('wallet');return {balanceMinor:f().balance};}
export async function reviewSaleStock(){f().calls.push('stock');if(f().stockError)throw new ApiFault(409,{code:'STOCK_UNIT_UNAVAILABLE',message:'Item unavailable.'});return {units:f().units};}
`;
const boundary=new Set(['identity','locations','customers','products','discounts','wallet','inventory','delivery'].map(x=>'../'+x+'/public.ts'));
const fixtureUrl='data:text/javascript,'+encodeURIComponent(source);
const hook=registerHooks({resolve(specifier,context,next){return context.parentURL===serviceUrl&&boundary.has(specifier)?{url:fixtureUrl,shortCircuit:true}:next(specifier,context);}});
const {SalesQuoteService}=await import(serviceUrl);hook.deregister();
const id=n=>`10000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const line={lineKey:'one',skuId:id(3),unitId:id(4),qty:'1',serialUnitRefs:[id(5)]};
const body={branchId:id(1),customerId:id(2),lines:[line],deliveryRequired:false,payments:[]};
function setup(overrides={}){
 const fixture={calls:[],scope:{type:'BRANCH',registration:null},priced:[{skuName:'Synthetic phone',unitLabel:'Piece',baseQty:'1',unitPriceMinor:'10000',taxClassId:null,minimumPriceMinor:'7500'}],discount:{status:'OK',lines:[{lineKey:'one',grossMinor:'10000',itemDiscountMinor:'1000',billDiscountMinor:'0',netInclusiveMinor:'9000'}],totalGrossMinor:'10000',totalDiscountMinor:'1000',totalNetInclusiveMinor:'9000'},balance:'5000',units:[{unitRef:id(5),serialDisplay:'Synthetic serial',imeis:['000000000000001']}],...overrides};
 globalThis[Symbol.for(fixtureKey)]=fixture;
 const grants=['sales.pos.view','sales.pos.quote','products.pricing.view','customers.lookup','sales.pos.payment_record'];
 const auth={async authorize(token,options,work){fixture.calls.push('auth');assert.equal(token,'session');assert.equal(options.csrf,'csrf');assert.equal(options.mutation,true);assert.deepEqual(options.actions,grants.slice(0,4));return work({async raw(sql){assert.match(sql,/SELECT to_char/);fixture.calls.push('clock');return {rows:[{business_date:'2026-11-28'}]};}},{actions:fixture.grants??grants});}};
 const service=new SalesQuoteService(auth);return {fixture,quote:(input=body)=>service.quote({token:'session',csrf:'csrf'},input)};
}
const code=c=>e=>e instanceof ApiFault&&e.safe.code===c;
test('real quote orchestrator reviews ordered owner reads and never authorizes posting',async()=>{const {fixture,quote}=setup();const q=await quote();assert.equal(q.status,'CONFIG_REQUIRED');assert.equal(q.netInclusiveMinor,'9000');assert.deepEqual(q.lines[0].serials,[{serialDisplay:'Synthetic serial',imeis:['000000000000001']}]);assert.equal('minimumPriceMinor' in q.lines[0],false);assert.equal('payableMinor' in q,false);assert.deepEqual(fixture.calls,['auth','scope','customer','price','clock','tax','discount','stock']);});
test('warehouse scope rejected before customer or product lookup',async()=>{const {fixture,quote}=setup({scope:{type:'WAREHOUSE',registration:null}});await assert.rejects(quote(),code('ACCESS_DENIED'));assert.deepEqual(fixture.calls,['auth','scope']);});
test('forged facts, non-v4 references and duplicate physical units denied before owner reads',async()=>{const {fixture,quote}=setup();for(const value of [{...body,payableMinor:'1'},{...body,branchId:'00000000-0000-0000-0000-000000000000'},{...body,lines:[line,{...line,lineKey:'two'}]}])await assert.rejects(quote(value),code('VALIDATION'));assert.deepEqual(fixture.calls,[]);});
test('missing price, expired coupon, stock failure and insufficient wallet are distinct errors',async()=>{for(const [overrides,expected,input] of [[{priced:null},'PRICE_CONFIG_REQUIRED',body],[{discount:{status:'EXPIRED',message:'Coupon expired.'}},'DISCOUNT_EXPIRED',body],[{stockError:true},'STOCK_UNIT_UNAVAILABLE',body],[{balance:'1'},'INSUFFICIENT_WALLET',{...body,payments:[{mode:'WALLET',amountMinor:'2'}]}]]){const {quote}=setup(overrides);await assert.rejects(quote(input),code(expected));}});
test('optional delivery and wallet are reviewed before stock and payment recording is permission-bound',async()=>{const {fixture,quote}=setup();await quote({...body,deliveryRequired:true,deliveryDetails:{typeId:id(6),date:'2026-12-01',address:'Synthetic road'},payments:[{mode:'WALLET',amountMinor:'100'}]});assert.deepEqual(fixture.calls,['auth','scope','customer','price','clock','tax','delivery','discount','wallet','stock']);const restricted=setup({grants:['sales.pos.view','sales.pos.quote','products.pricing.view','customers.lookup']});await assert.rejects(restricted.quote({...body,payments:[{mode:'CASH',amountMinor:'1'}]}),code('ACCESS_DENIED'));assert.deepEqual(restricted.fixture.calls,['auth','scope','customer']);});
