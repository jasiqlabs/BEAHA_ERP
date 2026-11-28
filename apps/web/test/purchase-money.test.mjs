import test from 'node:test';
import assert from 'node:assert/strict';
import {paise,rupees,convertedQuantity,remainingSerials} from '../src/modules/purchases/purchase-money.ts';
test('exact paise input and display',()=>{assert.equal(paise('100.01'),'10001');assert.equal(rupees('10001'),'100.01');assert.equal(paise('1.001'),null);assert.equal(paise('-1'),null);});
test('quantity conversion and incomplete serial count',()=>{assert.equal(convertedQuantity('1.25','4','1'),'5');assert.equal(convertedQuantity('2','1','1'),'2');assert.equal(convertedQuantity('1','1','3'),null);assert.equal(convertedQuantity('1','1','0'),null);assert.equal(convertedQuantity('0','1','1'),null);assert.equal(remainingSerials('2',1),'1');assert.equal(remainingSerials('2',2),null);assert.equal(remainingSerials('1.25',0),null);});
