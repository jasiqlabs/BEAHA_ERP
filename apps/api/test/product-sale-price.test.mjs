import test from 'node:test';
import assert from 'node:assert/strict';
import {selectSalePrice,SalePriceError} from '../src/modules/products/product-sale-price.ts';
const fail=(fn,reason)=>assert.throws(fn,e=>e instanceof SalePriceError&&e.reason===reason);
test('normal quote uses current configured rate without override permission',()=>assert.equal(selectSalePrice('10000','9000',undefined,false),'10000'));
test('any supplied override requires explicit permission',()=>{for(const v of ['10000','9500','11000'])fail(()=>selectSalePrice('10000','9000',v,false),'DENIED');});
test('authorized override at minimum and above is exact',()=>{for(const v of ['9000','9001','11000'])assert.equal(selectSalePrice('10000','9000',v,true),v);});
test('reject one paise below minimum without disclosing minimum',()=>fail(()=>selectSalePrice('10000','9000','8999',true),'BELOW_MINIMUM'));
test('reject unsupported zero price and invalid or overflowing input',()=>{for(const v of ['0','-1','1.5','1e3','9223372036854775808'])fail(()=>selectSalePrice('10000','0',v,true),'INVALID');fail(()=>selectSalePrice('100','101',undefined,true),'INVALID');});
