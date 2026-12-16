import test from 'node:test';
import assert from 'node:assert/strict';
import {parseCustomerSalesSummary,parseCustomerPurchasedProducts,customer360Api} from '../src/modules/customers/customer-360-api.ts';
const ref=n=>'10000000-0000-4000-8000-'+String(n).padStart(12,'0');
const empty='00000000-0000-0000-0000-000000000000';
const base={id:ref(1)+':'+empty,saleId:ref(2),invoiceDisplay:'QA/100',branchName:'QA branch',businessDate:'2026-12-16',productLabel:'QA accessory',quantity:'2.000000',unitLabel:'Piece',serial:null,imeis:[]};
test('customer totals preserve exact large minor-unit integers, distinguish empty history and reject invalid aggregates',()=>{
 const summary={invoiceCount:'2',totalMinor:'9007199254740993123',lastPurchaseDate:'2026-12-16'};
 assert.deepEqual(parseCustomerSalesSummary(summary),summary);
 assert.deepEqual(parseCustomerSalesSummary({invoiceCount:'0',totalMinor:'0',lastPurchaseDate:null}),{invoiceCount:'0',totalMinor:'0',lastPurchaseDate:null});
 for(const bad of [{...summary,totalMinor:1},{...summary,lastPurchaseDate:'2026-02-30'},{...summary,invoiceCount:'0'},{...summary,lastPurchaseDate:null}])assert.throws(()=>parseCustomerSalesSummary(bad));
});
test('purchased product history differentiates physical units from quantity rows and rejects inconsistent pages',()=>{
 const device={...base,id:ref(3)+':'+ref(4),serial:'QA-SERIAL',imeis:['123456789012345','123456789012346'],quantity:'1',unitLabel:'Physical unit'};
 const page={items:[base,device],nextCursor:'synthetic_cursor'};
 assert.deepEqual(parseCustomerPurchasedProducts(page),page);
 for(const row of [{...device,quantity:'2'},{...base,imeis:['123456789012345']},{...device,imeis:['123']},{...base,id:'forged'},{...base,quantity:'0'},{...device,id:base.id}])assert.throws(()=>parseCustomerPurchasedProducts({items:[row],nextCursor:null}));
 assert.throws(()=>parseCustomerPurchasedProducts({items:[base,base],nextCursor:null}));
 assert.throws(()=>parseCustomerPurchasedProducts({items:[],nextCursor:'synthetic_cursor'}));
});
test('profile read routes use exact customer reference and bounded product pagination',async()=>{
 const original=globalThis.fetch,urls=[];
 globalThis.fetch=async(url)=>{urls.push(String(url));return new Response(JSON.stringify(urls.length===1?{invoiceCount:'0',totalMinor:'0',lastPurchaseDate:null}:{items:[base],nextCursor:null}),{headers:{'Content-Type':'application/json'}});};
 try{await customer360Api.summary(ref(9));await customer360Api.products(ref(9),'synthetic_cursor');assert.ok(urls[0].endsWith('/sales/customer/'+ref(9)+'/summary'));assert.ok(urls[1].includes('/sales/customer/'+ref(9)+'/products?'));assert.ok(urls[1].includes('limit=25'));assert.ok(urls[1].includes('cursor=synthetic_cursor'));}finally{globalThis.fetch=original;}
});
