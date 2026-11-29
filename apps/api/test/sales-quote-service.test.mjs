import test from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {ApiFault} from '../src/platform/http-fault.ts';
const urls=['sales-quote-service','sales-checkout-core','sales-verified-policy'].map(n=>new URL('../src/modules/sales/'+n+'.ts',import.meta.url).href);
const faultUrl=new URL('../src/platform/http-fault.ts',import.meta.url).href,key='beaha-quote-service';
const source=`import {ApiFault} from ${JSON.stringify(faultUrl)};
const f=()=>globalThis[Symbol.for(${JSON.stringify(key)})];
const hit=x=>f().calls.push(x);
export const denied=()=>new ApiFault(403,{code:'ACCESS_DENIED',message:'Access denied.'});
export const invalid=(field,message)=>new ApiFault(422,{code:'VALIDATION',field,message});
export const stale=()=>new ApiFault(409,{code:'STALE',message:'Review again.'});
export function requireActions(a,...actions){if(actions.some(x=>!a.actions.includes(x)))throw denied();}
export const requireAdminKeys=()=>({operation:Buffer.alloc(32,7)});
export async function saleQuoteLocation(){hit('scope');if(f().warehouse)throw denied();return f().seller;}
export const saleCompletionLocation=()=>{throw Error('Unexpected completion');};
export async function customerSnapshot(){hit('customer');return f().customer;}
export async function prepareSalePriceLines(){hit('price');return f().priced;}
export async function getTaxPolicy(id){hit('tax');return f().policies[id]??{state:'CONFIG_REQUIRED'};}
export async function reviewSaleDelivery(){hit('delivery');return {typeName:'Synthetic',typeVersion:'1'};}
export async function quoteSaleDiscount(){hit('discount');return f().discount;}
export async function getBalance(){hit('wallet');return {balanceMinor:f().balance};}
export async function reviewSaleStock(){hit('stock');if(f().stockError)throw new ApiFault(409,{code:'STOCK_UNIT_UNAVAILABLE',message:'Item unavailable.'});return f().stock;}
export const consumeSaleCoupon=()=>{throw Error('Unexpected mutation');},lockSaleStockForCompletion=consumeSaleCoupon,debitForSale=consumeSaleCoupon,prepareForSale=consumeSaleCoupon,createForSale=consumeSaleCoupon,saleDeliveryPreparationFacts=consumeSaleCoupon,lockSaleOperation=consumeSaleCoupon,saleOperationStatus=consumeSaleCoupon,lockSaleDocumentWriter=consumeSaleCoupon;
`;
const boundary=new Set([...['identity','locations','customers','products','discounts','wallet','inventory','delivery'].map(x=>'../'+x+'/public.ts'),'./sales-operation.ts','./sales-document-store.ts']);
const stub='data:text/javascript,'+encodeURIComponent(source);
const hook=registerHooks({resolve(specifier,context,next){return urls.includes(context.parentURL)&&boundary.has(specifier)?{url:stub,shortCircuit:true}:next(specifier,context);}});
const {SalesQuoteService}=await import(urls[0]);hook.deregister();
const id=n=>`10000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const line={lineKey:'one',skuId:id(3),unitId:id(4),qty:'1',serialUnitRefs:[id(5)]};
const body={branchId:id(1),customerId:id(2),lines:[line],deliveryRequired:false,payments:[]};
const rule={invoiceFormat:'PREFIX_COUNTER',counterWidth:0,receiptFormat:'INVOICE_ORDINAL',receiptPrefix:'R-',receiptSeparator:'-',receiptTemplateRevision:'BE13_RECEIPT_A4_V1',allowUnpaid:true,placeModes:{'27':'INTRA_STATE','29':'INTER_STATE'},placeLabels:{'27':'Synthetic local','29':'Synthetic other'},defaultPlaceCode:'27'};
const registration={id:id(9),version:'1',gstin:'27ABCDE1234F1Z5',stateCode:'27',legalName:'Synthetic seller',registeredAddress:'Synthetic address'};
const configured={state:'CONFIGURED',classification:'GST',classId:id(10),policyId:id(11),classVersion:'1',revision:'1',basis:'INCLUSIVE',rateBps:1800,cgstBps:900,sgstBps:900,igstBps:1800,strategyKey:'INCL_REDUCING_UP_CGST_UP',effectiveFrom:'2026-04-01',effectiveTo:'2027-04-01'};
const priced={skuId:id(3),skuName:'Synthetic phone',hsn:'8517',unitLabel:'Piece',baseQty:'1',unitPriceMinor:'11800',taxClassId:id(10),minimumPriceMinor:'7500',skuVersion:'1',familyVersion:'1',numerator:'1',denominator:'1',priceVersion:'1'};
const discount={status:'OK',lines:[{lineKey:'one',grossMinor:'11800',itemDiscountMinor:'1180',billDiscountMinor:'0',netInclusiveMinor:'10620'}],totalGrossMinor:'11800',totalDiscountMinor:'1180',totalNetInclusiveMinor:'10620',revisionFingerprint:'a'.repeat(64)};
const grants=['sales.pos.view','sales.pos.quote','products.pricing.view','customers.lookup','sales.pos.payment_record'];
function setup(overrides={}){
 const f={calls:[],seller:{id:id(1),name:'Synthetic branch',active:true,registration:null},customer:{id:id(2),name:'Synthetic customer',version:'1'},priced:[priced],policies:{},rule,discount,balance:'5000',stock:{balances:[{skuId:id(3)}],units:[{unitRef:id(5),skuId:id(3),version:'1',serialDisplay:'Synthetic serial',imeis:['000000000000001']}]},...overrides};
 globalThis[Symbol.for(key)]=f;
 const tx={async raw(sql,params){
  if(sql.includes('business_date')){f.calls.push('clock');return {rows:[{business_date:'2026-11-28'}]};}
  if(sql.includes('p.checkout_rule')){f.calls.push('rule');assert.deepEqual(params,[id(1),id(9),'1','GST','2026-11-28','2026-11-28']);return {rows:f.rule?[{policy_ref:'synthetic-policy',financial_year_key:'TEST',checkout_rule:f.rule}]:[]};}
  if(sql.includes('series_id')){f.calls.push('series');return {rows:[{series_id:id(12),series_key:'TEST',prefix:'TEST/',series_version:'1',binding_version:'1',policy_ref:'synthetic-policy',template_revision:'BE13_GST_A4_V1'}]};}
  throw Error('Unexpected SQL');
 }};
 const auth={async authorize(token,options,work){f.calls.push('auth');assert.equal(token,'session');assert.equal(options.csrf,'csrf');assert.equal(options.mutation,true);assert.deepEqual(options.actions,grants.slice(0,4));return work(tx,{user:{id:id(13)},role:{id:id(14)},actions:f.grants??grants});}};
 const service=new SalesQuoteService(auth,{});return {f,quote:(input=body)=>service.quote({token:'session',csrf:'csrf'},input)};
}
const valid={seller:{id:id(1),active:true,registration},policies:{[id(10)]:configured}};
const code=c=>e=>e instanceof ApiFault&&e.safe.code===c;
test('real endpoint reviews a commercial cart without creating a tax or invoice claim',async()=>{const {f,quote}=setup();const q=await quote();assert.equal(q.status,'CONFIG_REQUIRED');assert.equal(q.netInclusiveMinor,'10620');assert.equal('fingerprint' in q,false);assert.deepEqual(q.lines[0].serials,[{serialDisplay:'Synthetic serial',imeis:['000000000000001']}]);assert.deepEqual(f.calls,['auth','scope','customer','price','clock','discount','stock']);});
test('actual verified policy resolver, series lookup and calculator return signed exact inclusive quote',async()=>{const {f,quote}=setup(valid);const q=await quote();assert.equal(q.status,'REVIEWED');assert.equal(q.payableMinor,'10600');assert.equal(q.taxableMinor,'9000');assert.equal(q.cgstMinor,'810');assert.equal(q.sgstMinor,'810');assert.equal(q.igstMinor,'0');assert.equal(q.roundingMinor,'-20');assert.equal(q.outstandingMinor,'10600');assert.equal(q.placeOfSupplyCode,'27');assert.match(q.fingerprint,/^v1\./);assert.equal(JSON.stringify(q).includes('synthetic-policy'),false);assert.deepEqual(f.calls,['auth','scope','customer','price','clock','tax','rule','series','discount','stock']);});
test('verified place options are required if no approved default; selecting another state uses IGST',async()=>{const z=setup({...valid,rule:{...rule,defaultPlaceCode:undefined}});const q=await z.quote();assert.equal(q.status,'PLACE_REQUIRED');assert.equal('fingerprint' in q,false);assert.deepEqual(q.placeOptions.map(x=>x.code),['27','29']);assert.equal((await z.quote({...body,placeOfSupplyCode:'99'})).status,'PLACE_REQUIRED');const reviewed=await z.quote({...body,placeOfSupplyCode:'29'});assert.equal(reviewed.status,'REVIEWED');assert.equal(reviewed.igstMinor,'1620');assert.equal(reviewed.cgstMinor,'0');});
test('invalid config and missing product revision remain unconfigured, warehouse scope denies before lookup',async()=>{for(const patch of [{...valid,rule:{...rule,receiptPrefix:''}},{...valid,policies:{}}])assert.equal((await setup(patch).quote()).status,'CONFIG_REQUIRED');const {f,quote}=setup({warehouse:true});await assert.rejects(quote(),code('ACCESS_DENIED'));assert.deepEqual(f.calls,['auth','scope']);});
test('forged money, invalid identifiers and duplicate serial references rejected before authorization',async()=>{const {f,quote}=setup();for(const v of [{...body,payableMinor:'1'},{...body,branchId:'00000000-0000-0000-0000-000000000000'},{...body,lines:[line,{...line,lineKey:'two'}]}])await assert.rejects(quote(v),code('VALIDATION'));assert.deepEqual(f.calls,[]);});
test('price, discount, wallet and stock errors are specific; payments require permission',async()=>{for(const [patch,expected,input] of [[{priced:null},'PRICE_CONFIG_REQUIRED',body],[{discount:{status:'EXPIRED',message:'Coupon expired.'}},'DISCOUNT_EXPIRED',body],[{stockError:true},'STOCK_UNIT_UNAVAILABLE',body],[{balance:'1'},'INSUFFICIENT_WALLET',{...body,payments:[{mode:'WALLET',amountMinor:'2'}]}],[{grants:grants.slice(0,4)},'ACCESS_DENIED',{...body,payments:[{mode:'CASH',amountMinor:'1'}]}]])await assert.rejects(setup(patch).quote(input),code(expected));});
