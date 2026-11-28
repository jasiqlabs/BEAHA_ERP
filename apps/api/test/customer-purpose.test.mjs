import test from 'node:test';
import assert from 'node:assert/strict';
import {permittedCustomerPurpose} from '../src/modules/customers/customer-purpose.ts';
test('approved receiving purposes require both current customer lookup and caller action',()=>{
 for(const purpose of ['sales.pos.quote','sales.pos.complete','estimates.create','estimates.edit','delivery.bookings.create','delivery.bookings.edit','complaints.lookup','complaints.create','complaints.edit']){
  assert.equal(permittedCustomerPurpose(purpose,['customers.lookup',purpose]),true);
  assert.equal(permittedCustomerPurpose(purpose,['customers.lookup']),false);
  assert.equal(permittedCustomerPurpose(purpose,[purpose,'customers.view']),false);
 }
});
test('arbitrary history, wallet, view and malformed purposes fail closed',()=>{
 for(const purpose of ['customers.view','sales.history.view','sales.invoice.view','estimates.view','estimates.print','estimates.convert','wallet.balance.view','delivery.bookings.view','complaints.history','toString','__proto__','',null,{},['sales.pos.quote']])assert.equal(permittedCustomerPurpose(purpose,['customers.lookup',String(purpose)]),false);
});
